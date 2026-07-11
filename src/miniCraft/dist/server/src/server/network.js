// Network message types for client-server communication.
export function parseMessage(data) {
    try {
        const parsed = JSON.parse(data);
        if (!parsed.type)
            return null;
        return parsed;
    }
    catch {
        return null;
    }
}
//# sourceMappingURL=network.js.map