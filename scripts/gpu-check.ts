import { chromium } from 'playwright';
const CHROME = 'C:/Program Files/Google/Chrome/Application/chrome.exe';
async function check(args: string[], label: string) {
  const browser = await chromium.launch({ headless: true, executablePath: CHROME, args });
  const page = await browser.newPage();
  await page.goto('about:blank');
  const info = await page.evaluate(() => {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') as WebGL2RenderingContext | null;
    if (!gl) return { ok: false };
    const dbg = gl.getExtension('WEBGL_debug_renderer_info');
    return {
      ok: true,
      vendor: dbg ? gl.getParameter(dbg.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
      renderer: dbg ? gl.getParameter(dbg.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      maxTex: gl.getParameter(gl.MAX_TEXTURE_SIZE),
    };
  });
  console.log(label, JSON.stringify(info));
  await browser.close();
}
async function main() {
  await check(['--no-sandbox'], 'default-headless');
  await check(['--no-sandbox','--use-angle=d3d11'], 'd3d11');
  await check(['--no-sandbox','--use-gl=angle','--use-angle=swiftshader','--enable-unsafe-swiftshader'], 'swiftshader');
  await check(['--no-sandbox','--enable-gpu','--use-angle=d3d11'], 'enable-gpu-d3d11');
}
main().catch(e=>{console.error(e);process.exit(1);});
