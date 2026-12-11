module.exports = async function (context, req) {
   const readings = context.bindings.readings || [];


   context.log(`Returning ${readings.length} reading(s)`);


   context.res = {
       status: 200,
       headers: { "Content-Type": "application/json" },
       body: {
           count: readings.length,
           readings: readings
       }
   };
};