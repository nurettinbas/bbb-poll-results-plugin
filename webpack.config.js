/* eslint-disable @typescript-eslint/no-var-requires */
const path = require('path');

// dist/manifest.json is written by scripts/finalize-manifest.mjs after the bundle is built,
// so it can carry the SRI hash of the exact file that was produced.
module.exports = {
  entry: './src/index.tsx',
  output: {
    filename: 'BbbPollResultsPlugin.js',
    library: 'BbbPollResultsPlugin',
    libraryTarget: 'umd',
    publicPath: '/',
    globalObject: 'this',
    path: path.resolve(__dirname, 'dist'),
    clean: true,
  },
  devServer: {
    allowedHosts: 'all',
    port: 4702,
    host: '0.0.0.0',
    hot: false,
    liveReload: false,
    client: { overlay: false },
    onBeforeSetupMiddleware: (devServer) => {
      if (!devServer) throw new Error('webpack-dev-server is not defined');
      devServer.app.get('/manifest.json', (req, res) => {
        res.sendFile(path.resolve(__dirname, 'manifest.json'));
      });
    },
  },
  module: {
    rules: [
      { test: /\.tsx?$/, use: 'ts-loader', exclude: /node_modules/ },
    ],
  },
  resolve: { extensions: ['.js', '.jsx', '.tsx', '.ts'] },
};
