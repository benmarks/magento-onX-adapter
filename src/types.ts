export interface AdapterOptions {
  apiUrl: string;
  authMethod: "token" | "oauth";
  accessToken?: string;
  oauthConsumerKey?: string;
  oauthConsumerSecret?: string;
  oauthAccessToken?: string;
  oauthAccessTokenSecret?: string;
  storeView: string;
  storeCurrency: string;
  apiVersion: string;
  timeout: number;
  retryAttempts: number;
  vendorNamespace: string;
  debugMode: boolean;
}

export enum ErrorCode {
  CONNECTION_FAILED = "CONNECTION_FAILED",
  AUTHENTICATION_FAILED = "AUTHENTICATION_FAILED",
  NOT_FOUND = "NOT_FOUND",
  INVALID_REQUEST = "INVALID_REQUEST",
  API_ERROR = "API_ERROR",
  TIMEOUT = "TIMEOUT",
}

export const DEFAULTS: Readonly<Omit<AdapterOptions, "apiUrl" | "authMethod">> = {
  storeView: "default",
  storeCurrency: "USD",
  apiVersion: "V1",
  timeout: 30000,
  retryAttempts: 3,
  vendorNamespace: "m2",
  debugMode: false,
};
