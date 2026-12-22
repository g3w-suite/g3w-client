/**
 * @file Node.js script used to compile code within the `src` folder 
 * 
 * @since 4.1.0
 */

// esbuild
const esbuild     = require('esbuild');

// Node.js
const crypto      = require('crypto');
const fs          = require('fs');
const path        = require('path');
const projectRoot = path.resolve(__dirname, '..');
process.chdir(projectRoot);
const execSync    = require('child_process').execSync;
const {
  compileStyle,
  compileTemplate,
  parse,
  rewriteDefault,
}                 = require('@vue/compiler-sfc');

const packageJSON = require('../package.json');
const packageLock = require('../package-lock.json');
const g3w         = require('../config');

// TODO: make use of "process.env" instead of setting local variables
let production   = false;
let outputFolder = g3w.admin_overrides_folder;

// ANSI color codes
const YELLOW__ = '\x1b[0;93m';
const GREEN__  = '\x1b[0;32m';
const __RESET  = '\x1b[0m';
const INFO__   = GREEN__ +'### ';
const __INFO   = ' ### ' + __RESET;
const H1__     = '\n\n' + INFO__;
const __H1     = __INFO + '\n';

// Locally developed client plugins = [ g3w.plugins ]
const dev_plugins = Array.from(new Set(g3w.plugins instanceof Array ? g3w.plugins : Object.keys(g3w.plugins)));
const corePlugins = ['editing', 'qplotly', 'qtimeseries'];

// --- CLI ---
const args = process.argv.slice(2);
const task = args[0];

(async () => {

  switch (task) {
    case 'dev':
    case 'build':
    case 'build:ci':

      // set NODE_ENV 
      production           = 'dev' !== task;
      process.env.NODE_ENV = production ? 'production' : 'development';
      outputFolder         = production ? g3w.admin_plugins_folder + '/client' : g3w.admin_overrides_folder;

      if (dev_plugins.length) {
        console.log(INFO__ + 'LOADED PLUGINS:'   + __RESET, `{\n  ${dev_plugins.join(', ')}\n}`);
      }

      // check node modules
      if (packageJSON.version !== packageLock.version) {
        execSync('npm install', { stdio: 'inherit' });
        console.log(H1__ + 'Process exited early due to missing packages being installed' + __H1);
        process.exit();
      }

      // reset symlinks
      fs.readdirSync(g3w.pluginsFolder).forEach(pluginName => {
        if (pluginName.startsWith('g3w-admin-')) {
          fs.unlinkSync(`${g3w.pluginsFolder}/${pluginName}`);
        }
      });

      // static plugins → moved into g3w-admin (4.x)
      for (const pluginName of corePlugins) {
        // detect legacy plugins (git)
        if (fs.existsSync(`${g3w.pluginsFolder}/${pluginName}/.git`)) {
          console.warn(`[WARN] legacy plugin: ${g3w.pluginsFolder}/${pluginName}\n`);
        }
        // static plugins
        if (!fs.existsSync(`${g3w.pluginsFolder}/g3w-admin-${pluginName}/`) && fs.existsSync(`${g3w.admin_plugins_folder}/${pluginName}`)) {
          fs.symlinkSync(path.resolve(`${g3w.admin_plugins_folder}/${pluginName}`), path.resolve(`${g3w.pluginsFolder}/g3w-admin-${pluginName}/`), 'junction');
        }
      }

      // pip plugins
      if (g3w.docker_plugins_folder) {
        fs.readdirSync(g3w.docker_plugins_folder).forEach(pluginName => {
          if (!fs.existsSync(`${g3w.pluginsFolder}/${pluginName}`)) {
            fs.symlinkSync(path.resolve(`${g3w.docker_plugins_folder}/${pluginName}`), path.resolve(`${g3w.pluginsFolder}/${pluginName}`), 'junction');
          }
        })
      }

      if (production) {
        // clean overrides
        fs.rmSync(`${g3w.admin_overrides_folder}/static/`,    { recursive: true, force: true });
        fs.rmSync(`${g3w.admin_overrides_folder}/templates/`, { recursive: true, force: true });
      }
      

      // Keep the checked-out README's heading in sync with package.json before building.
      const readme = (await fs.promises.readFile('./README.md', 'utf8')).split('\n');
      readme.splice(0, 1, `# G3W-CLIENT v${get_version()}`);
      await fs.promises.writeFile('./README.md', readme.join('\n'), 'utf8');

      await build_app();

      if (!production) {
        start_proxy_server();
      }

    break;

    case 'help':
    default:
      console.log(`\nUsage: node build/build.js <task>\n`);
      console.log(`Tasks:`);
      console.log(`  build         production build`);
      console.log(`  dev           development mode`);
      console.log(`  help          list available tasks`);
    break;
  }
})();

/**
 * Compile client application (src/app/main.js --> app.min.js)
 */
async function build_app() {

  const index  = `index.${production ? 'prod' : 'dev'}.js`

  console.log(INFO__ + 'App entry point:' + __RESET + ' → ' + `src/${index}` + '\n');
  console.log(INFO__ + 'Building client:' + __RESET + ' → ' + `${outputFolder}/static/client` + '\n');

  const version = get_version();
  const branch  = get_branch();

  const { promise, resolve } = Promise.withResolvers();

  const ctx = await esbuild.context({
    entryPoints: {
      'app.min':    `src/${index}`,
      'vendor.min': `src/g3w-vendors.js`
    },
    bundle:      true,
    minify:      production,
    sourcemap:   true,
    outdir:    `${outputFolder}/static/client`,
    define: {
      'process.env.g3w_client_rev': `"${ is_prod_branch(branch) ? version : version.split('-')[0] + '-' + branch }"`
    },
    // loader: {
    //   '.png':  'file',
    //   '.woff': 'file',
    //   '.woff2': 'file',
    //   '.eot': 'file',
    //   '.ttf': 'file',
    //   '.svg': 'file',
    //   },
    // assetNames: 'assets/[name]-[hash]',
    plugins: [
      {
        name: 'g3w-vue',
        setup(build) {
          build.onResolve({ filter: /^g3w-vue:style-injector$/ }, () => ({
            path: 'style-injector',
            namespace: 'g3w-vue'
          }));

          // Keep one style element per page and inject each component's styles only once.
          build.onLoad({ filter: /^style-injector$/, namespace: 'g3w-vue' }, () => ({
            loader: 'js',
            contents: `
export default function __vue_create_injector__() {
  const styles = __vue_create_injector__.styles ||= new Set();
  return function addStyle({ id, css, media, filename }) {
    if (styles.has(id)) return;
    if (!__vue_create_injector__.element) {
      const element = document.createElement('style');
      document.head.appendChild(element);
      __vue_create_injector__.element = element;
    }
    let code = css;
    if (media) code = '@media ' + media + ' {\\n' + code + '\\n}';
    __vue_create_injector__.element.appendChild(document.createTextNode('\\n/* ' + filename + ' */\\n' + code + '\\n'));
    styles.add(id);
  };
}`,
          }));

          // Compile the subset of Vue 2 SFC syntax used by g3w-client app; script setup and
          // external, module, or preprocessed style blocks are intentionally rejected.
          build.onLoad({ filter: /\.vue$/ }, async ({ path: filename }) => {
            const source      = await fs.promises.readFile(filename, 'utf8');
            const descriptor = parse({ source, filename });
            const errors = descriptor.errors
              .filter(error => !/^tag <(?:area|base|br|col|embed|hr|img|input|link|meta|param|source|track|wbr)\b.*has no matching end tag\.$/.test(error))
              .map(error => ({ text: error.message || String(error) }));

            if (descriptor.scriptSetup) {
              errors.push({ text: 'Vue script setup blocks are not supported.' });
            }

            // A content-derived ID keeps scoped CSS identifiers stable until the SFC changes.
            const id = crypto.createHash('sha256').update(filename + source).digest('hex').slice(0, 8);
            const scoped = descriptor.styles.some(style => style.scoped);
            let template;

            if (descriptor.template) {
              template = compileTemplate({
                source: descriptor.template.content,
                filename,
                id,
                scoped,
                isProduction: production,
                compilerOptions: { outputSourceRange: true }
              });
              errors.push(...template.errors.map(error => ({ text: error.msg || error.message || String(error) })));
            }

            const styles = descriptor.styles.map((style, index) => {
              if (style.lang || style.src || style.module) {
                errors.push({ text: `Unsupported style block in ${filename}.` });
                return null;
              }

              const result = compileStyle({
                source: style.content,
                filename,
                id: `data-v-${id}`,
                scoped: style.scoped ?? false
              });

              errors.push(...result.errors.map(error => ({ text: error.msg || error.message || String(error) })));
              return {
                id:       `${id}-${index}`,
                css:      esbuild.transformSync(result.code, { loader: 'css', minify: production }).code,
                media:    style.attrs.media || '',
                filename: path.relative(process.cwd(), filename).split(path.sep).join('/').replace(/\*\//g, '* /')
              };
            }).filter(Boolean);

            if (errors.length) {
              return { errors };
            }

            return {
              loader: 'js',
              resolveDir: path.dirname(filename),
              contents: `/* script */\n`
                + `${descriptor.script ? rewriteDefault(descriptor.script.content, '__vue_script__') : 'const __vue_script__ = {}'}\n\n/`
                + `* template */\n`
                + `${descriptor.template ? (template.code + '\nconst __vue_render__ = render;\nconst __vue_staticRenderFns__ = staticRenderFns;') : 'var __vue_render__ = undefined; var __vue_staticRenderFns__ = [];'}\n\n`
                + `const __vue_component__ = __vue_script__;\n`
                + `__vue_component__.render = __vue_render__;\n`
                + `__vue_component__.staticRenderFns = __vue_staticRenderFns__;\n`
                + `__vue_component__._compiled = true;\n`
                + `__vue_component__.__file = ${JSON.stringify(filename)};\n`
                + `${scoped ? `__vue_component__._scopeId = ${JSON.stringify(`data-v-${id}`)};` : ''}\n`
                + `/* style inject */\n`
                + `${styles.length ? `import __vue_create_injector__ from 'g3w-vue:style-injector';\n${JSON.stringify(styles)}.forEach(__vue_create_injector__());` : ''}\n`
                + `export default __vue_component__;`,
            };
          });
        }
      },
      {
        name: 'g3w-assets',
        setup(build) {
          build.onResolve({ filter: /\.(png|woff|woff2|eot|ttf|svg)(\?.*|#.*)?$/ }, args => {
            args.path = args.path.replace(/\w+fonts/g, 'fonts').replace('../fonts', './fonts'); // eg. "../webfonts/fa-regular-400.woff2" --> "./fonts/fa-regular-400.woff2"
            console.log(args.path);
            return {
              path: args.path,
              // Mark all assests as external
              external: true,
              // Redirect all paths starting with "images/" to "./public/images/"
              /*path.join(args.resolveDir, 'public', args.path)*/
            }
          });
          build.onEnd(async result => {
            if (result.errors.length) {
              console.error(await esbuild.formatMessages(result.errors, { kind: 'error', color: true }));
              return;
            }

            console.log(GREEN__ + '[client]' + __RESET + ' → ' + Math.round((fs.statSync(`${outputFolder}/static/client/app.min.js`).size + fs.statSync(`${outputFolder}/static/client/vendor.min.js`).size) / 1024)+ 'KB');

            // copy assets (fonts and images)
            copyDir(path.resolve('src/static'), path.resolve(outputFolder, 'static/client'));
            copyDir(path.resolve('node_modules/@fortawesome/fontawesome-free/webfonts'), path.resolve(outputFolder, 'static/client/fonts'));

            // compile app.css
            await esbuild.build({
              entryPoints: [path.resolve('src/static/app.css')],
              outfile: path.resolve(outputFolder, 'static/client/app.min.css'),
              minify: true,
              bundle: true,
              loader: {
              '.css': 'css',
              '.svg': 'file',
              '.woff': 'file',
              '.woff2': 'file',
              '.eot': 'file',
              '.ttf': 'file',
              },
              plugins: [
              {
                name: 'g3w-assets',
                setup(build) {
                build.onResolve({ filter: /\.(png|woff|woff2|eot|ttf|svg)(\?.*|#.*)?$/ }, args => {
                  args.path = args.path.replace(/\w+fonts/g, 'fonts').replace('../fonts', './fonts'); // eg. "../webfonts/fa-regular-400.woff2" --> "./fonts/fa-regular-400.woff2"
                  console.log(args.path);
                  // If the asset is inside node_modules, do not mark as external
                  return { path: args.path, external: !args.path.includes('node_modules') };
                });
                }
              }
              ]
            });

            resolve();
          })
        },
      },
    ]
  });
  if (production) {
    const result = await ctx.rebuild();
    if (result.errors.length) {
      process.exitCode = 1;
    }
    ctx.dispose();
  } else {
    ctx.watch();
    // watch for static files
    fs.watch(path.resolve('src/static'), { recursive: true }, (_, filename) => {
      if (filename && !filename.endsWith('.css')) { // Exclude CSS files from watch
        console.log(YELLOW__ + `File changed: ${filename}, rebuilding...` + __RESET);
        ctx.rebuild();
      }
    });
  }
  return promise;
}

function get_version() {
  // delete cache of require otherwise no package.json version rests the old (cache) one
  try {
    delete require.cache[require.resolve('../package.json')];
    return require('../package.json').version;
  } catch (error) {
    return packageJSON.version;
  }
}

function get_branch() {
  try {
    return execSync('git rev-parse --abbrev-ref HEAD', { encoding: 'utf8' }).trim();
  } catch(err) {
    console.warn(YELLOW__ + '[WARN] ' + __RESET + 'git repository not found');
  }
}

/**
 * @param { string } branchName
 * 
 * @returns { boolean } whether is a stable branch (eg. v3.9.x)
 * 
 * @since 3.10.0
 */
function is_prod_branch(branchName) {
  return ['dev', 'main', 'master'].includes(branchName) || /^v\d+\.\d+\.x$/.test(branchName);
}

/**
 * @param { string } src  folder
 * @param { string } dest folder
 * 
 * @since 4.1.0
 */
function copyDir(src, dest) {
  if (!fs.existsSync(dest)) {
    fs.mkdirSync(dest, { recursive: true });
  }
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    if (entry.isDirectory()) {
      copyDir(path.join(src, entry.name), path.join(dest, entry.name));
    } else {
      fs.copyFileSync(path.join(src, entry.name), path.join(dest, entry.name));
    }
  }
}


/**
 * Proxy demo server for Local Development
 * 
 * Starts the local development proxy on port 3000.
 * Serves locally built client/plugin assets when present and forwards all
 * other requests to `g3w.proxy`, adapting origins and text responses so the
 * remote application works from the local browser origin.
 *
 * @since 4.1.0
 */
async function start_proxy_server() {
  const http  = require('http');
  const https = require('https');
  const zlib  = require('zlib');

  //check if valid url
  try {
    const SERVER_URL = new URL(g3w.proxy);
    const contentTypes = {
      '.avif': 'image/avif',
      '.bmp': 'image/bmp',
      '.cjs': 'text/javascript',
      '.css': 'text/css',
      '.eot': 'application/vnd.ms-fontobject',
      '.gif': 'image/gif',
      '.htm': 'text/html',
      '.html': 'text/html',
      '.ico': 'image/x-icon',
      '.jpeg': 'image/jpeg',
      '.jpg': 'image/jpeg',
      '.js': 'text/javascript',
      '.json': 'application/json',
      '.map': 'application/json',
      '.md': 'text/markdown',
      '.mjs': 'text/javascript',
      '.mp3': 'audio/mpeg',
      '.mp4': 'video/mp4',
      '.png': 'image/png',
      '.pdf': 'application/pdf',
      '.php': 'application/x-httpd-php',
      '.svg': 'image/svg+xml',
      '.ttf': 'font/ttf',
      '.txt': 'text/plain',
      '.wasm': 'application/wasm',
      '.webm': 'video/webm',
      '.webmanifest': 'application/manifest+json',
      '.webp': 'image/webp',
      '.woff': 'font/woff',
      '.woff2': 'font/woff2',
      '.zip': 'application/zip',
      '.xml': 'application/xml'
    };

    const plugins = [
      { name: 'client', folder: g3w.admin_overrides_folder },
      ...fs.readdirSync(g3w.pluginsFolder)
        .filter(plugin => {
          const folder = path.join(g3w.pluginsFolder, plugin);
          return fs.existsSync(folder) && fs.statSync(folder).isDirectory();
        })
        .map(plugin => ({
          name: plugin.replace(/^g3w-admin-/, ''),
          folder: path.join(g3w.pluginsFolder, plugin)
        }))
    ];

    const server = http.createServer((req, res) => {
      let localOrigin, url;
      try {
        const forwardedHost  = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost:3000').split(',')[0].trim();
        const forwardedProto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
        const origin         = new URL(`${forwardedProto}://${forwardedHost}`);
        if (!['http:', 'https:'].includes(origin.protocol) || origin.host.toLowerCase() !== forwardedHost.toLowerCase()) {
          throw new Error('Invalid forwarded origin');
        }
        localOrigin = origin.origin;
        url = new URL(req.url, localOrigin);
      } catch {
        res.writeHead(400);
        res.end('Bad Request');
        return;
      }
      const plugin = plugins.find(({ name }) => {
        const pluginPath = `/static/${name}`;
        return url.pathname === pluginPath || url.pathname.startsWith(`${pluginPath}/`);
      });

      if (plugin) {
        let localPath = path.join(plugin.folder, url.pathname);
        // Also support plugins that keep static assets one directory below their root.
        if ('client' !== plugin.name && !fs.existsSync(localPath)) {
          localPath = fs.readdirSync(plugin.folder, { withFileTypes: true })
            .filter(entry => entry.isDirectory())
            .map(entry => path.join(plugin.folder, entry.name, url.pathname))
            .find(candidate => fs.existsSync(candidate) && fs.statSync(candidate).isFile());
        }
        // Serve locally only when the requested asset exists.
        if (localPath && fs.existsSync(localPath) && fs.statSync(localPath).isFile()) {
          console.log(true, '→', localPath);
          res.setHeader('Content-Type', contentTypes[path.extname(localPath).toLowerCase()] || 'application/octet-stream'); // Set appropriate Content-Type header
          res.end(fs.readFileSync(localPath));
          return;
        }
      }
      console.log(false, '→', `${SERVER_URL.origin.replace(/\/$/g, '')}${url.pathname}`);
      // Match the upstream protocol so the proxy can serve either HTTP or HTTPS targets.
      const transport = SERVER_URL.protocol === 'https:' ? https : http;
      const origin        = URL.canParse(req.headers.origin)  && new URL(req.headers.origin).origin;
      const referer       = URL.canParse(req.headers.referer) && new URL(req.headers.referer);
      const isLocalOrigin = value => localOrigin === value || 'http://localhost:3000' === value;
      const proxy     = transport.request({
        protocol: SERVER_URL.protocol,
        hostname: SERVER_URL.hostname,
        port:     SERVER_URL.port,
        path:     req.url,
        method:   req.method,
        headers: {
          ...req.headers,
          ...(isLocalOrigin(origin)          && { origin: SERVER_URL.origin }),
          ...(isLocalOrigin(referer?.origin) && { referer: SERVER_URL.origin + referer.pathname + referer.search }),
          host:              SERVER_URL.host,
          'accept-encoding': 'identity'
        },
        rejectUnauthorized: true,
      }, proxyRes => {
        const headers = { ...proxyRes.headers };
        // Keep same-server redirects and cookies usable on the local origin.
        // Rewrite only redirects with a Location header.
          const redirect = headers.location && new URL(headers.location, SERVER_URL);
        // Leave redirects to other hosts untouched.
        if (redirect && redirect.origin === SERVER_URL.origin) {
          headers.location = localOrigin + redirect.pathname + redirect.search + redirect.hash;
        }
        // Remove upstream cookie domains so the browser accepts cookies for localhost.
        if (headers['set-cookie']) {
          headers['set-cookie'] = headers['set-cookie']
            .map(cookie => cookie.split(';')
            .filter(attribute => !/^\s*domain\s*=/i.test(attribute))
            .join(';'));
        }
        // Rewrite only eligible text bodies; binary/media responses and bodyless
        // responses are passed through unchanged.
        // Stream pass-through responses without buffering or changing their payload.
        if (!(headers['content-type'] || '').includes('text') || req.url.startsWith('/media') || 'HEAD' === req.method || [204, 304].includes(proxyRes.statusCode)) {
          res.writeHead(proxyRes.statusCode, headers);
          proxyRes.pipe(res);
          return;
        }

        const chunks = [];
        proxyRes.on('data', chunk => chunks.push(chunk));
        proxyRes.on('end', () => {
          const originalBody = Buffer.concat(chunks);
          const encoding = (headers['content-encoding'] || '').toLowerCase();
          // Re-encode after rewriting so the response retains its original encoding.
          const decompress = { br: zlib.brotliDecompressSync, deflate: zlib.inflateSync, gzip: zlib.gunzipSync }[encoding];
          const compress   = { br: zlib.brotliCompressSync,   deflate: zlib.deflateSync, gzip: zlib.gzipSync }[encoding];
          let body = originalBody;

          try {
            // Unknown encodings cannot be safely rewritten; preserve the upstream response.
            if (encoding && !decompress) {
              res.writeHead(proxyRes.statusCode, headers);
              res.end(originalBody);
              return;
            }
            // Decompress only when the upstream declared a supported content encoding.
            if (decompress) {
              body = decompress(body);
            };
            body = Buffer.from(body.toString().replaceAll(SERVER_URL.origin, localOrigin));
            // Restore compression after rewriting so response headers remain accurate.
            if (compress) {
              body = compress(body);
            }
          } catch (error) {
            res.writeHead(proxyRes.statusCode, headers);
            res.end(originalBody);
            return;
          }

          delete headers['transfer-encoding'];
          headers['content-length'] = body.length;
          res.writeHead(proxyRes.statusCode, headers);
          res.end(body);
        });
      });

      proxy.on('error', error => {
        console.warn(error);
        // Once headers are sent, terminate the partial response instead of sending a second status.
        if (res.headersSent) {
          return res.destroy(error);
        }
        res.writeHead(502);
        res.end('Bad Gateway');
      });
      req.pipe(proxy);
    });

    server.listen(3000, () => {
      console.log('\n' + GREEN__ + 'Proxy server running at: http://localhost:3000' + __RESET);
      console.log('\n' + 'Remote server: ' + SERVER_URL.origin + '\n');
    });
  } catch(e) {
    console.warn(e);
  }
}

