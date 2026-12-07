import {Tokenizer} from '@tagadapay/core-js/core';
window.TagadaTokenize=async(card,environment)=>{const t=new Tokenizer({environment:environment||'production'});await t.initialize();const r=await t.tokenizeCard(card);return typeof r==='string'?r:(r&&r.tagadaToken)||r};
