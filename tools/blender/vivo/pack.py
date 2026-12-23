import base64,gzip
b=lambda f:base64.b64encode(gzip.compress(open(f,'rb').read(),9)).decode()
h=open('tpl.html').read().replace('__M__',open('m.json').read()).replace('__V__',b('v.bin')).replace('__I__',b('i.bin')); open('index.html','w').write(h); print(len(h)/1e6,'MB')
