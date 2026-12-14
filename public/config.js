'use strict';
// Site settings. The OAuth client ID is public by design (it only works from the authorized origin).
window.SITE_CONFIG = {
  // Paste the Google Cloud OAuth "Web application" client ID here.
  clientId: '73406212193-lnu3asguulookhdrei3fm1i3dmcq083e.apps.googleusercontent.com',
  scopes: ['openid', 'email', 'https://www.googleapis.com/auth/drive'],
  // SHA-256 of each invited, lower-case Gmail address (kept hashed so the addresses are not published).
  // printf %s 'you@example.com' | sha256sum
  allowedEmailHashes: [
    '78025f136cb8955b6f6ca3602d663880dc9e5136d7d7d0902099c19c81c40719',
    '120cb9b8db4b957a719886d99c019ec1472072889e917e70944a0566dcb68716',
    '25873d260d7ae441a9c52aaa40a572bcbc553e83ba1878422f3c6b0a39158355',
  ],
  driveRoot: '26 - 【AI 網站資料】',
  driveFolder: '記帳',
  spreadsheetName: '記帳',
  receiptsFolder: '收據照片',
};
