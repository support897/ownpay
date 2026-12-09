// Automated escrow rules. Money rule: the money is taken like any payment and stays in your own gateway account.
// Velour holds the RELEASE: nothing is marked released until the buyer agrees, you release it, or the hold time ends with no dispute.
const DAY=+process.env.ESCROW_DAY_MS||864e5;
const sync=(x,now=Date.now())=>{const e=x.escrow;if(!e)return false;
 if(x.status==='refunded'&&e.state!=='refunded'){e.state='refunded';e.at=now;return true}
 if(x.status==='paid'&&!e.state){e.state='held';e.held_at=now;e.rel_at=now+e.days*DAY;return true}return false};
const release=(x,by,now=Date.now())=>{const e=x.escrow;if(!e||!['held','disputed'].includes(e.state)||x.status!=='paid')return false;e.state='released';e.at=now;e.by=by;return true};
const dispute=(x,reason,now=Date.now())=>{const e=x.escrow;if(!e||e.state!=='held')return false;e.state='disputed';e.at=now;e.reason=String(reason||'').slice(0,300);return true};
const due=(x,now=Date.now())=>!!(x.escrow&&x.escrow.state==='held'&&x.escrow.rel_at<=now);
const label={held:'In escrow',released:'Released',disputed:'Disputed',refunded:'Refunded'};
module.exports={sync,release,dispute,due,label,DAY};
