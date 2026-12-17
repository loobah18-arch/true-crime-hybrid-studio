import { Config } from '@remotion/cli/config';

const gl = (process.env.REMOTION_GL || 'swangle') as 'angle' | 'swangle' | 'swiftshader' | 'egl' | 'angle-egl' | 'vulkan';
Config.setChromiumOpenGlRenderer(gl);
Config.setVideoImageFormat('jpeg');
Config.setJpegQuality(90);
Config.setConcurrency(1);
Config.setDelayRenderTimeoutInMilliseconds(240000);
