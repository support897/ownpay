# Deploys the site to Vercel. Needs the Vercel token in env VERCEL_TOKEN and project "ownpay" (settings already saved there).
import os,json,base64,urllib.request,time
V=os.environ['VERCEL_TOKEN'];TEAM=os.environ.get('VERCEL_TEAM','team_eVVNwqpDWrnLnGjeMbAJyMLc')
files=["concierge.js","polish.js","security.js","payouts.js","theme.js","studioui.js","storecopy.js","emailer.js","crmui.js",'oauth.js','hosts.js','hub.js','escrow.js','setup.js','roles.js','ai.js','home.js','app.js','store.js','ui.js','acquirer.js','lib.js','adapters/custom.js','adapters/manual.js','adapters/hosted.js','adapters/paypal.js','icons.js','icons-data.json','shopify.js','package.json','vercel.json','api/index.js','adapters/index.js','adapters/stripe.js','adapters/nmi.js','mail.js','brand.js','ui2.js','adapters/tagada.js','tagada-bundle.js','tagada-server.js','adapters/template.js']
body={'name':'ownpay','project':'ownpay','target':'production','projectSettings':{'framework':None},'files':[{'file':f,'data':base64.b64encode(open(f,'rb').read()).decode(),'encoding':'base64'} for f in files]}
r=urllib.request.Request(f'https://api.vercel.com/v13/deployments?teamId={TEAM}&forceNew=1',method='POST',headers={'Authorization':'Bearer '+V,'Content-Type':'application/json'},data=json.dumps(body).encode())
d=json.load(urllib.request.urlopen(r));print(d['id'])
for i in range(40):
    time.sleep(4);x=json.load(urllib.request.urlopen(urllib.request.Request(f"https://api.vercel.com/v13/deployments/{d['id']}?teamId={TEAM}",headers={'Authorization':'Bearer '+V})))
    if x['readyState'] in('READY','ERROR','CANCELED'):print(x['readyState'],x.get('alias'),x.get('errorMessage'));break
