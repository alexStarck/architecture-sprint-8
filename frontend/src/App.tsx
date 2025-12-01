import React from 'react';
import { ReactKeycloakProvider } from '@react-keycloak/web';
import Keycloak, { KeycloakConfig } from 'keycloak-js';
import ReportPage from './components/ReportPage';

const keycloakConfig: KeycloakConfig = {
  url: process.env.REACT_APP_KEYCLOAK_URL || "http://localhost:8080",
  realm: process.env.REACT_APP_KEYCLOAK_REALM || "prosthesis-realm",
  clientId: process.env.REACT_APP_KEYCLOAK_CLIENT_ID || "prosthesis-frontend"
};

if (!keycloakConfig.url || !keycloakConfig.realm || !keycloakConfig.clientId) {
  console.error('Keycloak configuration error:', keycloakConfig);
}

const keycloak = new Keycloak(keycloakConfig);

const App: React.FC = () => {
  console.log('Initializing Keycloak with config:', {
    url: keycloakConfig.url,
    realm: keycloakConfig.realm,
    clientId: keycloakConfig.clientId
  });

  return (
    <ReactKeycloakProvider
      authClient={keycloak}
      initOptions={{
        onLoad: 'login-required',
        pkceMethod: 'S256',
        checkLoginIframe: false,
        enableLogging: true,
        checkLoginIframeInterval: -1,
        flow: 'standard',
        timeSkew: 0
      }}
      onEvent={(event, error) => {
        console.log('Keycloak event:', event, error);
        if (event === 'onAuthError' || event === 'onInitError') {
          console.error('Keycloak error:', event, error);
        }
      }}
    >
      <div className="App">
        <ReportPage />
      </div>
    </ReactKeycloakProvider>
  );
};

export default App;