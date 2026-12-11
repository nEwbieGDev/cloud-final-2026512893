// S03: dew point formula from the scenario card (Magnus formula)
function calcDewPoint(T, RH) {
    const g = Math.log(RH / 100) + (17.62 * T) / (243.12 + T);
    const dewPoint = (243.12 * g) / (17.62 - g);
    return Math.round(dewPoint * 100) / 100;   // round to 2 decimal places
}

// S03 status bands (uses the ROUNDED dew point)
function getStatus(dewPoint) {
    if (dewPoint < 5) return 'LOW';
    if (dewPoint < 15) return 'NORMAL';
    return 'CONDENSATION RISK';
}

module.exports = async function (context, eventHubMessages) {
    const docs = [];

    eventHubMessages.forEach((message, i) => {
        let data = message;
        if (typeof data === 'string') {
            try {
                data = JSON.parse(data);
            } catch (err) {
                context.log.error('Not valid JSON, skipped:', message);
                return;
            }
        }

        const props = (context.bindingData.systemPropertiesArray || [])[i] || {};
        const deviceId = props['iothub-connection-device-id'] || data.deviceId || 'unknown';

        const T = Number(data.temperature);
        const RH = Number(data.humidity);
        // ln(0) is -Infinity, so skip bad readings instead of saving nonsense
        if (!Number.isFinite(T) || !Number.isFinite(RH) || RH <= 0) {
            context.log.warn('Bad reading, skipped:', JSON.stringify(data));
            return;
        }

        const dewPoint = calcDewPoint(T, RH);

        docs.push({
            id: `${context.invocationId}-${i}`,
            deviceId: deviceId,
            scenario: data.scenario,
            temperature: T,
            humidity: RH,
            dewPoint: dewPoint,
            status: getStatus(dewPoint),
            receivedAt: new Date().toISOString()
        });
    });

    context.bindings.outputDocuments = docs;
    context.log(`Saved ${docs.length} reading(s) to Cosmos DB`);
};