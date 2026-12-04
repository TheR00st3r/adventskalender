// Grafik-Einstellungen für den Testbrowser: unter Windows rechnet die Grafikkarte (Direct3D 11),
// sonst die CPU (SwiftShader). Mit TEST_GPU=0 bzw. TEST_GPU=1 lässt sich das erzwingen.
const gpu = process.env.TEST_GPU ? process.env.TEST_GPU !== '0' : process.platform === 'win32';
export const GL = [
  ...(gpu ? ['--use-angle=d3d11', '--enable-gpu'] : ['--use-angle=swiftshader', '--enable-unsafe-swiftshader']),
  '--ignore-gpu-blocklist',
];
