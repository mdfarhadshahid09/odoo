export function helloCustomerDisplay(from, ...args) {
    console.log(`[WebRTC] Hello from ${from}! Args:`, args);
}
export function helloAll(from, ...args) {
    console.log(`[WebRTC] Hello everyone! Message from ${from}:`, args);
}

export const webrtcMessageHandlers = {
    helloCustomerDisplay,
    helloAll,
};
