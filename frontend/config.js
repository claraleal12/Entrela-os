window.APP_CONFIG = {"cognitoDomain": "https://us-east-1qryefr8m8.auth.us-east-1.amazoncognito.com", "clientId": "4kv426a09hfbb2b8npddm5315q", "redirectUri": "https://clara.soneca.web.ufersa.dev.br/", "logoutUri": "https://clara.soneca.web.ufersa.dev.br/", "websocketUrl": "wss://chat.clara.soneca.web.ufersa.dev.br", "tokenQueryParam": "token", "profileApiUrl": "https://api.clara.soneca.web.ufersa.dev.br"};

// Ajusta o retorno do Cognito somente no AWS Amplify.
if (window.location.hostname === "main.d1j08cwjw60vnf.amplifyapp.com") {
  window.APP_CONFIG.redirectUri = window.location.origin + "/";
  window.APP_CONFIG.logoutUri = window.location.origin + "/";
}

// Ajusta o retorno do Cognito somente no AWS Amplify.
if (window.location.hostname === "main.d1j08cwjw60vnf.amplifyapp.com") {
  window.APP_CONFIG.redirectUri = window.location.origin + "/";
  window.APP_CONFIG.logoutUri = window.location.origin + "/";
}
