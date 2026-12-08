import {Tokenizer,getBasisTheoryApiKey,getGoogleTenantId,createTagadaToken} from '@tagadapay/core-js/core';
import {isApplePayAvailable,startApplePaySession,applePayTokenToTagadaToken,isGooglePayAvailable,startGooglePaySession} from './node_modules/@tagadapay/core-js/dist/payments/index.js';
window.TagadaTokenize=async(card,environment)=>{const t=new Tokenizer({environment:environment||'production'});await t.initialize();const r=await t.tokenizeCard(card);return typeof r==='string'?r:(r&&r.tagadaToken)||r};
const gTok=t=>{const c=t.card||{};return createTagadaToken({id:t.id,type:'google_pay',data:{expiration_month:c.expiration_month,expiration_year:c.expiration_year},metadata:{rawProviderResponse:{card:{last4:c.last4,bin:c.bin,brand:c.brand}}}})};
window.TagadaWallets={
 avail:async()=>({apple:await isApplePayAvailable().catch(()=>false),google:await isGooglePayAvailable(false).catch(()=>false)}),
 apple:(o,req,pay)=>startApplePaySession({basisTheoryApiKey:getBasisTheoryApiKey('production'),merchantRegistrationId:o.reg||undefined,countryCode:o.country,storeName:o.name},req,{onSuccess:async(t,c)=>{const ok=await pay(applePayTokenToTagadaToken(t),c);return {status:ok===true?'success':ok==='pending'?'unknown':'failure'}},onError:o.onError,onCancel:o.onCancel}),
 google:(o,req,pay)=>startGooglePaySession({basisTheoryApiKey:getBasisTheoryApiKey('production'),basisTheoryTenantId:getGoogleTenantId('production'),merchantId:o.gmid,merchantName:o.name,countryCode:o.country},req,{onSuccess:async(t,c)=>{await pay(gTok(t),c)},onError:o.onError,onCancel:o.onCancel})};
