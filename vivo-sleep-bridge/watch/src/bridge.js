// Uhr = BLE-Peripherie: Puls als Standard-Pulsgurt (0x180D), Bewegung über einen eigenen Dienst.
const base = (id) => `0000${id}-0000-1000-8000-00805f9b34fb`
export const HR_SERVICE = base('180d')
export const HR_CHAR = base('2a37')
const CCCD = base('2902')
export const MOTION_SERVICE = '5a5e0001-7c1b-4d0a-9f5e-2b6f3c8d1e70'
export const MOTION_CHAR = '5a5e0002-7c1b-4d0a-9f5e-2b6f3c8d1e70'

const TICK_MS = 10000 // Sleep as Android erwartet ein Maximum pro 10 s
const STALE_MS = 60000
const HR_MAX_AGE_MS = 5 * 60000
const NOTIFY = 3
const READ = 4

const hrBytes = (bpm) => new Uint8Array([0, bpm]).buffer
const motionBytes = (ms2) => {
  const v = Math.min(65535, Math.round(ms2 * 100))
  return new Uint8Array([v & 255, v >> 8]).buffer
}

export function createBridge({ sensor, health, ble, onConnected, now = Date.now }) {
  const state = { connected: false, bpm: 0, motion: -1, sent: 0, error: '' }
  let server = null
  let timer = null
  let clients = []
  let max = -1
  let accelAt = 0
  let hrAt = 0
  let hrSubscribedAt = 0

  const fail = (what) => (data, code) => {
    state.error = `${what}: ${code} ${data}`
  }

  function onHeartRate(value, at) {
    if (value > 0 && value < 256 && at >= hrAt) {
      state.bpm = Math.round(value)
      hrAt = at
    }
  }

  function subscribeAccel() {
    accelAt = now()
    sensor.subscribeAccelerometer({
      interval: 'normal',
      callback: ({ x, y, z }) => {
        accelAt = now()
        max = Math.max(max, Math.sqrt(x * x + y * y + z * z))
      },
      fail: fail('Bewegung'),
    })
  }

  function subscribeHeartRate() {
    hrSubscribedAt = now()
    const dataType = health.DATA_TYPES.HEART_RATE
    health.subscribeSample({
      dataType,
      callback: (s) => onHeartRate(s.value, now()),
      fail: fail('Puls'),
    })
    health.getRecentSamples({
      dataTypes: [dataType],
      success: (r) => r[0] && r[0].data && onHeartRate(r[0].data.value, r[0].data.timeStamp),
      fail: fail('Puls'),
    })
  }

  function unsubscribeHeartRate() {
    health.unsubscribeSample({ dataType: health.DATA_TYPES.HEART_RATE })
  }

  function notify(serviceUuid, characteristicUuid, characteristicValue) {
    clients.forEach((id) => {
      const ok = server.notifyCharacteristicChanged(id, {
        serviceUuid,
        characteristicUuid,
        characteristicValue,
        confirm: false,
      })
      if (ok !== false) state.sent++
    })
  }

  function tick() {
    const t = now()
    // Nur echte, frische Werte senden: lieber eine Lücke als erfundener Schlaf.
    state.motion = max
    max = -1
    if (state.motion >= 0) notify(MOTION_SERVICE, MOTION_CHAR, motionBytes(state.motion))
    if (t - hrAt > HR_MAX_AGE_MS) state.bpm = 0
    if (state.bpm) notify(HR_SERVICE, HR_CHAR, hrBytes(state.bpm))

    // Das System kann Sensor-Abos still beenden, darum neu anmelden.
    if (t - accelAt > STALE_MS) {
      sensor.unsubscribeAccelerometer()
      subscribeAccel()
    }
    if (t - Math.max(hrAt, hrSubscribedAt) > STALE_MS) {
      unsubscribeHeartRate()
      subscribeHeartRate()
    }
  }

  function startSensors() {
    max = -1
    hrAt = 0
    subscribeAccel()
    subscribeHeartRate()
    timer = setInterval(tick, TICK_MS)
  }

  function stopSensors() {
    clearInterval(timer)
    timer = null
    sensor.unsubscribeAccelerometer()
    unsubscribeHeartRate()
  }

  function setClient(id, on) {
    clients = clients.filter((c) => c !== id)
    if (on) clients.push(id)
    const connected = clients.length > 0
    if (connected === state.connected) return
    state.connected = connected
    if (connected) startSensors()
    else {
      stopSensors()
      advertise()
    }
    onConnected(connected)
  }

  function advertise() {
    server.startAdvertising(
      { interval: 400, connectable: true },
      { serviceUuids: [HR_SERVICE, MOTION_SERVICE] }
    )
  }

  function addService(serviceUuid, characteristicUuid, initial) {
    const ok = server.addService({
      serviceUuid,
      isPrimary: true,
      includeServices: [],
      characteristics: [
        {
          serviceUuid,
          characteristicUuid,
          characteristicValue: initial,
          properties: [NOTIFY, READ],
          descriptors: [
            {
              serviceUuid,
              characteristicUuid,
              descriptorUuid: CCCD,
              descriptorValue: new Uint8Array([0, 0]).buffer,
            },
          ],
        },
      ],
    })
    if (ok === false) throw new Error('addService ' + serviceUuid.slice(0, 8))
  }

  const respond = (req, value) =>
    server.sendResponse({
      deviceId: req.deviceId,
      transId: req.transId,
      status: 0,
      offset: req.offset,
      value,
    })

  function start() {
    server = ble.createGattServer()
    server.subscribeConnectStateChange({
      callback: (d) => {
        // Die Doku nennt das Feld in der Tabelle transId, im Beispiel state.
        const s = d.state === undefined ? d.transId : d.state
        if (s === 2) setClient(d.deviceId, true)
        else if (s === 0) setClient(d.deviceId, false)
      },
      fail: fail('Verbindung'),
    })
    server.subscribeDescriptorWrite({
      callback: (req) => {
        if (req.needRsp) respond(req, req.value)
      },
      fail: fail('Deskriptor'),
    })
    server.subscribeCharacteristicRead({
      callback: (req) =>
        respond(
          req,
          req.characteristicUuid.toLowerCase() === HR_CHAR
            ? hrBytes(state.bpm)
            : motionBytes(Math.max(0, state.motion))
        ),
      fail: fail('Lesen'),
    })
    addService(HR_SERVICE, HR_CHAR, hrBytes(0))
    addService(MOTION_SERVICE, MOTION_CHAR, motionBytes(0))
    advertise()
  }

  function stop() {
    if (timer) stopSensors()
    if (server) {
      server.stopAdvertising()
      server.close()
      server = null
    }
  }

  return { state, start, stop }
}
