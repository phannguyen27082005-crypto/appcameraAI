const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');

function load(available) {
  const nativeLoads = [];
  const lazyComponent = {};
  const react = {
    createElement: (type, props, ...children) => ({ type, props, children }),
    lazy: () => lazyComponent,
    Suspense: 'Suspense',
    useEffect: fn => fn(),
  };
  const output = ts.transpileModule(fs.readFileSync('src/components/LiveKitViewer.tsx', 'utf8'), {
    compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React, esModuleInterop: true },
  }).outputText;
  const context = { exports: {}, require: name => {
    if (name === 'react') return react;
    if (name === 'react-native') return { NativeModules: available ? { LKRNWebRTCModule: {} } : {}, StyleSheet: { create: s => s }, View: 'View', Text: 'Text' };
    nativeLoads.push(name);
    throw new Error('Native SDK evaluated without a native build');
  } };
  vm.runInNewContext(output, context);
  return { Viewer: context.exports.LiveKitViewer, nativeLoads, lazyComponent };
}
test('missing WebRTC module renders instructions without evaluating the native SDK', () => {
  const { Viewer, nativeLoads } = load(false);
  const statuses = [];
  const result = Viewer({ cameraId: 'CAM-01', onStatus: s => statuses.push(s) });
  assert.equal(result.type, 'View');
  assert.ok(JSON.stringify(result).includes('Expo Go'));
  assert.deepEqual(statuses, ['disconnected']);
  assert.deepEqual(nativeLoads, []);
});
test('native build selects the deferred viewer instead of the unavailable screen', () => {
  const { Viewer, lazyComponent } = load(true);
  const result = Viewer({ cameraId: 'CAM-01', onStatus: () => assert.fail('must not report unavailable') });
  assert.equal(result.type, 'Suspense');
  assert.equal(result.children[0].type, lazyComponent);
});
