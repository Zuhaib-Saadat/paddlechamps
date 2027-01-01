// A graphics chip that draws nothing. Loaded into the page before the game: everything runs as usual, only the picture stays empty,
// so that a browser without a real chip plays at full speed.
(() => {
  const real = HTMLCanvasElement.prototype.getContext;
  const K = WebGL2RenderingContext.prototype;
  const limits = new Map([
    [K.VERSION, 'WebGL 2.0 (nothing is drawn)'],
    [K.SHADING_LANGUAGE_VERSION, 'WebGL GLSL ES 3.00'],
    [K.VENDOR, 'none'],
    [K.RENDERER, 'none'],
    [K.MAX_TEXTURE_IMAGE_UNITS, 16],
    [K.MAX_VERTEX_TEXTURE_IMAGE_UNITS, 16],
    [K.MAX_COMBINED_TEXTURE_IMAGE_UNITS, 32],
    [K.MAX_TEXTURE_SIZE, 4096],
    [K.MAX_CUBE_MAP_TEXTURE_SIZE, 4096],
    [K.MAX_VERTEX_ATTRIBS, 16],
    [K.MAX_VERTEX_UNIFORM_VECTORS, 1024],
    [K.MAX_FRAGMENT_UNIFORM_VECTORS, 1024],
    [K.MAX_VARYING_VECTORS, 30],
    [K.MAX_SAMPLES, 4],
    [K.MAX_UNIFORM_BUFFER_BINDINGS, 24],
  ]);
  const make = canvas => {
    let lost = false;
    const own = {
      canvas,
      getParameter: p => (p === K.SCISSOR_BOX || p === K.VIEWPORT ? [0, 0, canvas.width, canvas.height] : (limits.get(p) ?? 0)),
      getContextAttributes: () => ({ alpha: true, antialias: true, depth: true, stencil: false, premultipliedAlpha: true }),
      getSupportedExtensions: () => [],
      getExtension: name =>
        name === 'WEBGL_lose_context'
          ? {
              loseContext: () => {
                lost = true;
                canvas.dispatchEvent(new WebGLContextEvent('webglcontextlost', { cancelable: true }));
              },
              restoreContext: () => {
                lost = false;
                canvas.dispatchEvent(new WebGLContextEvent('webglcontextrestored'));
              },
            }
          : null,
      getShaderPrecisionFormat: () => ({ precision: 23, rangeMin: 127, rangeMax: 127 }),
      getShaderParameter: () => true,
      getProgramParameter: (_, what) =>
        what === K.ACTIVE_UNIFORMS || what === K.ACTIVE_ATTRIBUTES || what === K.ACTIVE_UNIFORM_BLOCKS ? 0 : true,
      getShaderInfoLog: () => '',
      getProgramInfoLog: () => '',
      getAttribLocation: () => -1,
      getUniformLocation: () => null,
      getUniformBlockIndex: () => 0,
      checkFramebufferStatus: () => K.FRAMEBUFFER_COMPLETE,
      getError: () => 0,
      isContextLost: () => lost,
      clientWaitSync: () => K.ALREADY_SIGNALED,
    };
    for (const what of ['Buffer', 'Framebuffer', 'Program', 'Renderbuffer', 'Shader', 'Texture', 'VertexArray', 'Query', 'Sampler'])
      own['create' + what] = () => ({});
    own.fenceSync = () => ({});
    const nothing = () => undefined;
    return new Proxy(own, {
      get: (o, name) => {
        if (name in o) return o[name];
        if (name === 'drawingBufferWidth') return canvas.width;
        if (name === 'drawingBufferHeight') return canvas.height;
        if (typeof name !== 'string' || name === 'then') return undefined;
        if (name === name.toUpperCase()) return K[name];
        return (o[name] = nothing);
      },
    });
  };
  const made = new WeakMap();
  HTMLCanvasElement.prototype.getContext = function (kind, options) {
    if (kind !== 'webgl2' && kind !== 'webgl') return real.call(this, kind, options);
    if (!made.has(this)) made.set(this, make(this));
    return made.get(this);
  };
  // A chip that draws nothing also has no picture to hand out.
  const url = HTMLCanvasElement.prototype.toDataURL;
  HTMLCanvasElement.prototype.toDataURL = function (...a) {
    return made.has(this) ? 'data:image/gif;base64,R0lGODlhAQABAAAAACw=' : url.apply(this, a);
  };
})();
