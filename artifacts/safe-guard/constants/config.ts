/**
 * Backend connection configuration
 * 
 * IMPORTANT: Update BACKEND_IP to your PC's WiFi IP address.
 * Find it by running `ipconfig` in CMD → look for IPv4 under Wi-Fi adapter.
 */

// Your PC's WiFi IP address
const BACKEND_IP = "localhost";
const BACKEND_PORT = "9090";

// WebSocket URL for audio streaming
export const BACKEND_WS_URL = `ws://${BACKEND_IP}:${BACKEND_PORT}/audio`;

// REST API base URL
export const BACKEND_HTTP_URL = `http://${BACKEND_IP}:${BACKEND_PORT}/api`;
