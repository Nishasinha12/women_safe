/**
 * Backend connection configuration
 *
 * IMPORTANT: Update BACKEND_IP to your PC's WiFi IP address.
 * Find it by running `ipconfig` in CMD → look for IPv4 under Wi-Fi adapter.
 */

// Your PC's WiFi IP address — change to "localhost" for emulator, or your WiFi IP for device testing
const BACKEND_IP = "192.168.43.63";
const BACKEND_PORT = "9090";

// REST API base URL (used for all endpoints including classify)
export const BACKEND_HTTP_URL = `http://${BACKEND_IP}:${BACKEND_PORT}/api`;
