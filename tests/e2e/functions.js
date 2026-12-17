exports.startBrowser = browser =>
  browser
    .init()
    .url('https://localhost:8080')
    .waitForElementVisible('#app')
    .assert.title('MEW Permissionless Interface by cp0x');
