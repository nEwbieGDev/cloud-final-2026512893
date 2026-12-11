module.exports = async function (context, documents) {
  context.bindings.signalRMessages = documents.map(doc => ({
    target: "newReading",
    arguments: [{
      deviceId: doc.deviceId,
      scenario: doc.scenario,
      temperature: doc.temperature,
      humidity: doc.humidity,
      dewPoint: doc.dewPoint,
      status: doc.status,
      receivedAt: doc.receivedAt
    }]
  }));
  context.log(`Broadcast ${documents.length} reading(s)`);
};