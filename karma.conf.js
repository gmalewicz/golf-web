// Karma configuration file, see link for more information
// https://karma-runner.github.io/1.0/config/configuration-file.html

const fs = require('fs');
const path = require('path');

// The environment config (src/assets/app-config.json) is gitignored, so a clean checkout (CI) has none and
// Karma would log a 404 for every test that loads it. Serve the committed test config instead.
function appConfigMiddlewareFactory() {
  const testConfig = path.join(__dirname, 'src/assets/app-config-test.json');
  return (req, res, next) => {
    if (req.url.split('?')[0] === '/assets/app-config.json' && fs.existsSync(testConfig)) {
      res.setHeader('Content-Type', 'application/json');
      res.end(fs.readFileSync(testConfig));
    } else {
      next();
    }
  };
}

module.exports = function (config) {
  config.set({
    basePath: '',
    frameworks: ['jasmine', '@angular-devkit/build-angular'],
    files: [
      "node_modules/bootstrap/dist/css/bootstrap.min.css"
    ],
    beforeMiddleware: ['appConfig'],
    plugins: [
      require('karma-jasmine'),
      require('karma-chrome-launcher'),
      require('karma-coverage'),
      
      require('karma-spec-reporter'),
      { 'middleware:appConfig': ['factory', appConfigMiddlewareFactory] },
    ],
    client: {
      clearContext: false, // leave Jasmine Spec Runner output visible in browser
      jasmine: {
        random: false,
      }
    },
    jasmineHtmlReporter: {
      suppressAll: true // removes the duplicated traces
    },
    coverageReporter: {
      dir: require('path').join(__dirname, './coverage'),
      subdir: '.',
      reporters: [
      { type: 'lcov', subdir: 'lcov-report' }
      ]
    },
    specReporter: {
      maxLogLines: 5,         // limit number of lines logged per test
      suppressErrorSummary: true,  // do not print error summary
      suppressFailed: false,  // do not print information about failed tests
      suppressPassed: false,  // do not print information about passed tests
      suppressSkipped: true,  // do not print information about skipped tests
      showSpecTiming: false // print the time elapsed for each spec
    },
    reporters: ['spec'],
    port: 9876,
    colors: true,
    logLevel: config.LOG_INFO,
    autoWatch: true,
    browsers: ['ChromeHeadlessNoSandbox'],
    customLaunchers: {
      ChromeHeadlessNoSandbox: {
        base: 'ChromeHeadless',
        flags: ['--no-sandbox']
      }
    },
    singleRun: false,
    restartOnFileChange: true,
  });
};
