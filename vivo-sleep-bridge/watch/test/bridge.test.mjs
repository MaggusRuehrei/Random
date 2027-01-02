import { test, mock } from 'node:test'
import assert from 'node:assert/strict'
import { createBridge, HR_CHAR, MOTION_CHAR } from '../src/bridge.js'

function setup() {
  mock.timers.enable({ apis: ['setInterval', 'Date'], now: 1e12 })
  const h = { sent: [], adverts: 0, accelSubs: 0, hrSubs: 0, recent: [], screen: [] }
  const server = {
    subscribeConnectStateChange: (o) => (h.conn = o.callback),
    subscribeDescriptorWrite: (o) => (h.descWrite = o.callback),
    subscribeCharacteristicRead: (o) => (h.read = o.callback),
    addService: () => true,
    startAdvertising: () => h.adverts++,
    stopAdvertising() {},
    close() {},
    sendResponse: (r) => (h.response = r),
    notifyCharacteristicChanged: (id, c) =>
      h.sent.push([id, c.characteristicUuid, ...new Uint8Array(c.characteristicValue)]),
  }
  const bridge = createBridge({
    ble: { createGattServer: () => server },
    sensor: {
      subscribeAccelerometer: (o) => (h.accelSubs++, (h.accel = o.callback)),
      unsubscribeAccelerometer: () => (h.accel = null),
    },
    health: {
      DATA_TYPES: { HEART_RATE: 0 },
      subscribeSample: (o) => (h.hrSubs++, (h.hr = o.callback)),
      unsubscribeSample: () => (h.hr = null),
      getRecentSamples: (o) => o.success(h.recent),
    },
    onConnected: (c) => h.screen.push(c),
  })
  bridge.start()
  return { h, bridge }
}

test('sendet das 10-s-Maximum und den Puls an das verbundene Handy', (t) => {
  t.after(() => mock.timers.reset())
  const { h } = setup()
  assert.equal(h.accelSubs, 0, 'Sensoren erst bei Verbindung')
  h.conn({ deviceId: 'A', state: 2 })
  h.accel({ x: 0, y: 0, z: 9.81 })
  h.accel({ x: 0, y: 0, z: 1 })
  h.hr({ value: 58 })
  mock.timers.tick(10000)
  assert.deepEqual(h.sent, [
    ['A', MOTION_CHAR, 0xd5, 0x03],
    ['A', HR_CHAR, 0, 58],
  ])
})

test('erfindet ohne Sensordaten nichts und meldet sich neu an', (t) => {
  t.after(() => mock.timers.reset())
  const { h } = setup()
  h.recent = [{ data: { value: 70, timeStamp: 1e12 - 10 * 60000 } }]
  h.conn({ deviceId: 'A', transId: 2 })
  mock.timers.tick(70000)
  assert.deepEqual(h.sent, [], 'zehn Minuten alter Puls ist nicht live')
  assert.equal(h.accelSubs, 2)
  assert.equal(h.hrSubs, 2)
})

test('stoppt nach dem Trennen die Sensoren und ist wieder auffindbar', (t) => {
  t.after(() => mock.timers.reset())
  const { h } = setup()
  h.conn({ deviceId: 'A', state: 2 })
  h.conn({ deviceId: 'A', state: 0 })
  assert.equal(h.accel, null)
  assert.equal(h.hr, null)
  assert.equal(h.adverts, 2)
  assert.deepEqual(h.screen, [true, false])
  mock.timers.tick(20000)
  assert.deepEqual(h.sent, [])
})

test('bestätigt das Abonnieren nur, wenn das Handy eine Antwort will', (t) => {
  t.after(() => mock.timers.reset())
  const { h } = setup()
  const value = new Uint8Array([1, 0]).buffer
  h.descWrite({ deviceId: 'A', transId: 7, offset: 0, needRsp: false, value })
  assert.equal(h.response, undefined)
  h.descWrite({ deviceId: 'A', transId: 8, offset: 0, needRsp: true, value })
  assert.equal(h.response.transId, 8)
})
