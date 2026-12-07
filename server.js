// Local / own-server start. On Vercel, api/index.js uses the same handler.
const http=require('http'),{handler,billDue,retryOutbox}=require('./app');
const PORT=process.env.PORT||3000;
http.createServer(handler).listen(PORT,()=>console.log('OwnPay on port',PORT));
setInterval(()=>{billDue().catch(console.error);retryOutbox().catch(console.error)},+process.env.TICK_MS||60000);
