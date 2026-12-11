module.exports = async function (context, req) {
    const from = req.query.from;
    const to = req.query.to;
    const readings = context.bindings.readings || [];

    context.log(`History ${from} -> ${to}: ${readings.length} reading(s)`);

    context.res = {
        status: 200,
        headers: { "Content-Type": "application/json" },
        body: { from: from, to: to, count: readings.length, readings: readings }
    };
};
