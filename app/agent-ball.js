/* Eggist Agent Ball. Self-contained canvas element, no external requests for built-in skins. */
(() => {
  if (customElements.get('agent-ball')) return;
  const skins = {
    openai: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNzIxIiBoZWlnaHQ9IjcyMSIgdmlld0JveD0iMCAwIDcyMSA3MjEiIGZpbGw9Im5vbmUiIHhtbG5zPSJodHRwOi8vd3d3LnczLm9yZy8yMDAwL3N2ZyI+CjxnIGNsaXAtcGF0aD0idXJsKCNjbGlwMF8xNjM3XzI5MzQpIj4KPGcgY2xpcC1wYXRoPSJ1cmwoI2NsaXAxXzE2MzdfMjkzNCkiPgo8cGF0aCBkPSJNMzA0LjI0NiAyOTQuNjExVjI0OS4wMjhDMzA0LjI0NiAyNDUuMTg5IDMwNS42ODcgMjQyLjMwOSAzMDkuMDQ0IDI0MC4zOTJMNDAwLjY5MiAxODcuNjEyQzQxMy4xNjcgMTgwLjQxNSA0MjguMDQyIDE3Ny4wNTggNDQzLjM5NCAxNzcuMDU4QzUwMC45NzEgMTc3LjA1OCA1MzcuNDQgMjIxLjY4MiA1MzcuNDQgMjY5LjE4MkM1MzcuNDQgMjcyLjU0IDUzNy40NCAyNzYuMzc5IDUzNi45NTkgMjgwLjIxOEw0NDEuOTU0IDIyNC41NThDNDM2LjE5NyAyMjEuMjAxIDQzMC40MzcgMjIxLjIwMSA0MjQuNjggMjI0LjU1OEwzMDQuMjQ2IDI5NC42MTFaTTUxOC4yNDUgNDcyLjE0NVYzNjMuMjI0QzUxOC4yNDUgMzU2LjUwNSA1MTUuMzY0IDM1MS43MDcgNTA5LjYwOCAzNDguMzQ5TDM4OS4xNzQgMjc4LjI5Nkw0MjguNTE5IDI1NS43NDNDNDMxLjg3NyAyNTMuODI2IDQzNC43NTcgMjUzLjgyNiA0MzguMTE1IDI1NS43NDNMNTI5Ljc2MiAzMDguNTIzQzU1Ni4xNTQgMzIzLjg3OSA1NzMuOTA1IDM1Ni41MDUgNTczLjkwNSAzODguMTcxQzU3My45MDUgNDI0LjYzNiA1NTIuMzE1IDQ1OC4yMjUgNTE4LjI0NSA0NzIuMTQxVjQ3Mi4xNDVaTTI3NS45MzcgMzc2LjE4MkwyMzYuNTkyIDM1My4xNTJDMjMzLjIzNSAzNTEuMjM1IDIzMS43OTQgMzQ4LjM1NCAyMzEuNzk0IDM0NC41MTVWMjM4Ljk1NkMyMzEuNzk0IDE4Ny42MTcgMjcxLjEzOSAxNDguNzQ5IDMyNC40IDE0OC43NDlDMzQ0LjU1NSAxNDguNzQ5IDM2My4yNjQgMTU1LjQ2OCAzNzkuMTAyIDE2Ny40NjNMMjg0LjU3OCAyMjIuMTY0QzI3OC44MjIgMjI1LjUyMSAyNzUuOTQyIDIzMC4zMTkgMjc1Ljk0MiAyMzcuMDM5VjM3Ni4xODZMMjc1LjkzNyAzNzYuMTgyWk0zNjAuNjI2IDQyNS4xMjJMMzA0LjI0NiAzOTMuNDU1VjMyNi4yODNMMzYwLjYyNiAyOTQuNjE2TDQxNy4wMDIgMzI2LjI4M1YzOTMuNDU1TDM2MC42MjYgNDI1LjEyMlpNMzk2Ljg1MiA1NzAuOTg5QzM3Ni42OTggNTcwLjk4OSAzNTcuOTg5IDU2NC4yNyAzNDIuMTUxIDU1Mi4yNzZMNDM2LjY3NCA0OTcuNTc0QzQ0Mi40MzEgNDk0LjIxNyA0NDUuMzExIDQ4OS40MTkgNDQ1LjMxMSA0ODIuNjk5VjM0My41NTJMNDg1LjEzOCAzNjYuNTgyQzQ4OC40OTUgMzY4LjQ5OSA0ODkuOTM2IDM3MS4zNzkgNDg5LjkzNiAzNzUuMjE5VjQ4MC43NzhDNDg5LjkzNiA1MzIuMTE3IDQ1MC4xMDkgNTcwLjk4NSAzOTYuODUyIDU3MC45ODVWNTcwLjk4OVpNMjgzLjEzNCA0NjMuOTlMMTkxLjQ4NiA0MTEuMjExQzE2NS4wOTQgMzk1Ljg1NCAxNDcuMzQzIDM2My4yMjkgMTQ3LjM0MyAzMzEuNTYyQzE0Ny4zNDMgMjk0LjYxNiAxNjkuNDE1IDI2MS41MDkgMjAzLjQ4IDI0Ny41OTNWMzU2Ljk5MUMyMDMuNDggMzYzLjcxIDIwNi4zNjEgMzY4LjUwOCAyMTIuMTE3IDM3MS44NjZMMzMyLjA3NCA0NDEuNDM3TDI5Mi43MjkgNDYzLjk5QzI4OS4zNzIgNDY1LjkwNyAyODYuNDkxIDQ2NS45MDcgMjgzLjEzNCA0NjMuOTlaTTI3Ny44NTkgNTQyLjY4QzIyMy42MzkgNTQyLjY4IDE4My44MTMgNTAxLjg5NSAxODMuODEzIDQ1MS41MTRDMTgzLjgxMyA0NDcuNjc1IDE4NC4yOTQgNDQzLjgzNiAxODQuNzcxIDQzOS45OTdMMjc5LjI5NSA0OTQuNjk4QzI4NS4wNTEgNDk4LjA1NiAyOTAuODEyIDQ5OC4wNTYgMjk2LjU2OCA0OTQuNjk4TDQxNy4wMDIgNDI1LjEyN1Y0NzAuNzFDNDE3LjAwMiA0NzQuNTQ5IDQxNS41NjIgNDc3LjQyOSA0MTIuMjA0IDQ3OS4zNDZMMzIwLjU1NyA1MzIuMTI2QzMwOC4wODEgNTM5LjMyMyAyOTMuMjA2IDU0Mi42OCAyNzcuODU0IDU0Mi42OEgyNzcuODU5Wk0zOTYuODUyIDU5OS43NzZDNDU0LjkxMSA1OTkuNzc2IDUwMy4zNyA1NTguNTEzIDUxNC40MSA1MDMuODEyQzU2OC4xNDkgNDg5Ljg5NiA2MDIuNjk2IDQzOS41MTUgNjAyLjY5NiAzODguMTc2QzYwMi42OTYgMzU0LjU4NyA1ODguMzAzIDMyMS45NjIgNTYyLjM5MiAyOTguNDVDNTY0Ljc5MSAyODguMzczIDU2Ni4yMzEgMjc4LjI5NiA1NjYuMjMxIDI2OC4yMjRDNTY2LjIzMSAxOTkuNjExIDUxMC41NzEgMTQ4LjI2NyA0NDYuMjc0IDE0OC4yNjdDNDMzLjMyMiAxNDguMjY3IDQyMC44NDYgMTUwLjE4NCA0MDguMzcgMTU0LjUwNUMzODYuNzc1IDEzMy4zOTIgMzU3LjAyNiAxMTkuOTU4IDMyNC40IDExOS45NThDMjY2LjM0MiAxMTkuOTU4IDIxNy44ODMgMTYxLjIyIDIwNi44NDMgMjE1LjkyMUMxNTMuMTA0IDIyOS44MzcgMTE4LjU1NyAyODAuMjE4IDExOC41NTcgMzMxLjU1N0MxMTguNTU3IDM2NS4xNDYgMTMyLjk1IDM5Ny43NzEgMTU4Ljg2MSA0MjEuMjgzQzE1Ni40NjIgNDMxLjM2IDE1NS4wMjIgNDQxLjQzNyAxNTUuMDIyIDQ1MS41MUMxNTUuMDIyIDUyMC4xMjMgMjEwLjY4MiA1NzEuNDY2IDI3NC45NzggNTcxLjQ2NkMyODcuOTMxIDU3MS40NjYgMzAwLjQwNyA1NjkuNTQ5IDMxMi44ODMgNTY1LjIyOEMzMzQuNDczIDU4Ni4zNDEgMzY0LjIyMiA1OTkuNzc2IDM5Ni44NTIgNTk5Ljc3NloiIGZpbGw9ImJsYWNrIi8+CjwvZz4KPC9nPgo8ZGVmcz4KPGNsaXBQYXRoIGlkPSJjbGlwMF8xNjM3XzI5MzQiPgo8cmVjdCB3aWR0aD0iNzIwIiBoZWlnaHQ9IjcyMCIgZmlsbD0id2hpdGUiIHRyYW5zZm9ybT0idHJhbnNsYXRlKDAuNjA2OTM0IDAuMDk5OTc1NikiLz4KPC9jbGlwUGF0aD4KPGNsaXBQYXRoIGlkPSJjbGlwMV8xNjM3XzI5MzQiPgo8cmVjdCB3aWR0aD0iNDg0LjEzOSIgaGVpZ2h0PSI0NzkuODE4IiBmaWxsPSJ3aGl0ZSIgdHJhbnNmb3JtPSJ0cmFuc2xhdGUoMTE4LjU1NyAxMTkuOTU4KSIvPgo8L2NsaXBQYXRoPgo8L2RlZnM+Cjwvc3ZnPgo=',
    deepseek: 'data:image/svg+xml;base64,PHN2ZyB3aWR0aD0iNzE3IiBoZWlnaHQ9IjUyOCIgaWQ9IuWbvuWxgl8xIiBkYXRhLW5hbWU9IuWbvuWxgiAxIiB4bWxucz0iaHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmciIHZpZXdCb3g9IjAgMCA3MS42OSA1Mi43NiI+PGRlZnM+PHN0eWxlPi5jbHMtMXtmaWxsOiM0ZDZiZmU7fTwvc3R5bGU+PC9kZWZzPjxwYXRoIGlkPSJwYXRoIiBjbGFzcz0iY2xzLTEiIGQ9Ik01MjMuNzcsMjc2LjM0Yy0uNzYtLjM4LTEuMDguMzMtMS41My42OWE0LDQsMCwwLDAtLjQxLjQxLDUuMDcsNS4wNywwLDAsMS00LjEsMS44Nyw4LDgsMCwwLDAtNi40NiwyLjUzLDUuODIsNS44MiwwLDAsMC0zLjcyLTQuNjIsNi4zOSw2LjM5LDAsMCwxLTIuODUtMS45NCw3Ljc2LDcuNzYsMCwwLDEtLjkyLTIuMzFjLS4xNi0uNDgtLjMyLTEtLjg3LTEuMDVzLS44My40MS0xLjA3LjgyYTExLDExLDAsMCwwLTEuMjYsNS41LDExLjksMTEuOSwwLDAsMCw1LjQ5LDEwLjE0Ljc1Ljc1LDAsMCwxLC4zOSwxYy0uMjUuODQtLjU0LDEuNjUtLjc5LDIuNDktLjE3LjUzLS40MS42NS0xLC40MmExNi42MywxNi42MywwLDAsMS01LjE4LTMuNTJjLTIuNTYtMi40OC00Ljg4LTUuMjEtNy43Ni03LjM1LS42OC0uNS0xLjM2LTEtMi4wNi0xLjQxLTIuOTQtMi44Ni4zOS01LjIsMS4xNi01LjQ4cy4yOC0xLjI5LTIuMzMtMS4yOC01LC44OC04LDJhOC4yMyw4LjIzLDAsMCwxLTEuMzkuNDEsMjguNjcsMjguNjcsMCwwLDAtOC42MS0uMywxOC41NywxOC41NywwLDAsMC0xMy40NCw3LjgzYy00LDUuNDctNC45MSwxMS42Ny0zLjc2LDE4LjE1YTI3LjY4LDI3LjY4LDAsMCwwLDEwLDE2Ljg4LDI2LjgsMjYuOCwwLDAsMCwxOS4yMyw2LjM5YzQuNDMtLjI1LDkuMzYtLjg0LDE0LjkyLTUuNTVhMTMuODQsMTMuODQsMCwwLDAsNS4zMiwxLjE4LDE3LjI0LDE3LjI0LDAsMCwwLDUuMDktLjM4YzIuMi0uNDYsMi4wNS0yLjUsMS4yNS0yLjg3LTYuNDMtMy01LTEuNzgtNi4zLTIuNzcsMy4yNy0zLjg3LDguMi03Ljg5LDEwLjEzLTIwLjkyYTEyLjQ0LDEyLjQ0LDAsMCwwLDAtMi41MmMwLS41MS4xLS43MS42OC0uNzZhMTIuNTUsMTIuNTUsMCwwLDAsNC42Mi0xLjQyYzQuMTctMi4yOCw1Ljg1LTYsNi4yNS0xMC41MUExLjU3LDEuNTcsMCwwLDAsNTIzLjc3LDI3Ni4zNFptLTM2LjM0LDQwLjM3Yy02LjI0LTQuOS05LjI3LTYuNTItMTAuNTItNi40NXMtMSwxLjQxLS43LDIuMjhhOC40OSw4LjQ5LDAsMCwwLDEuMTEsMi4yMSwxLjE0LDEuMTQsMCwwLDEtLjM0LDEuOGMtMiwxLjI0LTUuNS0uNDItNS42Ni0uNWEyNi4wOCwyNi4wOCwwLDAsMS05Ljg3LTkuODgsMzAuMTUsMzAuMTUsMCwwLDEtMy44Ny0xMy4zOWMtLjA2LTEuMTUuMjgtMS41NiwxLjQyLTEuNzdhMTQuMzEsMTQuMzEsMCwwLDEsNC41Ny0uMTEsMjguNTYsMjguNTYsMCwwLDEsMTYuMzMsOC4yOSw1NC4wNiw1NC4wNiwwLDAsMSw2LjU4LDguNjMsNDEuNDYsNDEuNDYsMCwwLDAsNy40MSw4LjcxLDI0LjM2LDI0LjM2LDAsMCwwLDIuNjYsMkM0OTQuMTYsMzE4LjgyLDQ5MC4xNiwzMTguODcsNDg3LjQzLDMxNi43MVptMy0xOS4yM2EuOTIuOTIsMCwwLDEsLjkyLS45Mi44My44MywwLDAsMSwuMzIuMDYuOC44LDAsMCwxLC4zNC4yMi45LjksMCwwLDEsLjI1LjY0LjkyLjkyLDAsMCwxLTEuODMsMFptOS4yOSw0Ljc2YTUuMjcsNS4yNywwLDAsMS0xLjc3LjQ4LDMuNzUsMy43NSwwLDAsMS0yLjM4LS43NiwzLjU3LDMuNTcsMCwwLDEtMS42NS0yLjI2LDUuMTYsNS4xNiwwLDAsMSwwLTEuNzYsMiwyLDAsMCwwLS43MS0yLjE3LDMuMSwzLjEsMCwwLDAtMi4wNi0uNTksMS42MywxLjYzLDAsMCwxLS43Ni0uMjQuNzUuNzUsMCwwLDEtLjM0LTEuMDcsMy40NywzLjQ3LDAsMCwxLC41Ny0uNjIsMy45LDMuOSwwLDAsMSwzLjQzLDAsMTAsMTAsMCwwLDEsMywyLjM0LDE4LjYyLDE4LjYyLDAsMCwxLDIsMi43MywxMC45LDEwLjksMCwwLDEsMS4zMywyLjUzQzUwMC42NSwzMDEuNDcsNTAwLjQsMzAyLDQ5OS43MSwzMDIuMjRaIiB0cmFuc2Zvcm09InRyYW5zbGF0ZSgtNDUyLjgzIC0yNzEuOTEpIi8+PC9zdmc+',
    blank: ''
  };
  const states = {
    idle:['待命',5.8],listening:['倾听',3.65],reasoning:['思考',4.3],
    webSearch:['查资料',3.8],mcpToolCall:['调用工具',3.6],completed:['回复完毕',1.15]
  };
  const tau = 2 * Math.PI, {sin, cos, PI, min, max} = Math;
  const clamp = x => min(1, max(0, x));
  function ease(x) { x=clamp(x); return x*x*(3-2*x); }
  const ramp = (p,a,b) => ease((p-a)/(b-a));
  const pulse = (p,center,width) => ease(1-Math.abs(p-center)/width);
  function track(p, ...keys) {
    for (let i=2; i<keys.length; i+=2) {
      if (p<=keys[i]) return keys[i-1]+(keys[i+1]-keys[i-1])*ramp(p,keys[i-2],keys[i]);
    }
    return keys.at(-1);
  }
  const paths = new Map();
  function path(d) {
    if (!paths.has(d)) paths.set(d,new Path2D(d));
    return paths.get(d);
  }
  const builtins = new Map();
  function skinImage(src) {
    if (!src) return null;
    if (builtins.has(src)) return builtins.get(src);
    const img = new Image();
    img.src = src;
    if (Object.values(skins).includes(src)) builtins.set(src,img);
    return img;
  }

  // The same 300 × 216 stage is used at card and detail sizes.
  // Sampled from the player's 06 / 07 reference. One cell per solid pixel block.
  // Anchor the brim, not the bottom of the silhouette (the helmet has an ear guard).
  const gear={
    wizard:{
      width:196,brim:9.3,x:0,
      colors:'1e1413 b5726e 875552 543533 342120 6d4442 d78783 503231 5e3b39 ab6b68 3d2726 432a29 bc7673 c77d7a a96a67 66403e'
    },
    miningHelmet:{
      width:168,brim:5,x:-9,
      colors:'322103 4d3026 bab011 f0eb81 806616 ffc08d feeea2 ffa67f'
    }
  };
  for(const spec of Object.values(gear)){
    spec.palette=Object.fromEntries(spec.colors.split(' ').map((rgb,i)=>[String.fromCharCode(65+i),'#'+rgb]));
  }
  const hats={
    wizard:[
      '    AAAA         ',
      '  AABBBCA        ',
      ' ACCDDEFGA       ',
      ' AAAAAHFFGA      ',
      ' A  AIFFFFJA     ',
      '    AIFFFFFDA    ',
      '   AEDDDDDDDKAAA ',
      '   AEEEEEEEELCCCA',
      ' AAIEMNNMOOCCAAA ',
      'APPCOAAAAAAAE    ',
      ' AAA             '
    ],
    miningHelmet:[
      '  AAAAABBB ',
      ' ACDCCEAFGB',
      'ACDDDCCEAHB',
      'ACCDDDCEEAB',
      'AECCAAAAAA ',
      'AEEA       ',
      ' AEA       ',
      '  A        '
    ],
    grove:[
      '         #####                  ',
      '       ##LLGGG###               ',
      '     ##LLLGGvGGGG#              ',
      '    #LLGLGGvvvGGvv#             ',
      '   #LGGGGvvGGvvvVv#             ',
      '   #GGvvvVGvvvVvVV#      ###    ',
      '    #VvvV#VV#V##V#     ##rwr#   ',
      '     ###a#Da#a#       #Rrrrwr#  ',
      '        #aDa#   L   G  ##ww##   ',
      '   L  G  #Da#  LG   vG  #ll# G  ',
      ' #LGGLLLG#Da#GGGLGGLGLGGGGLLGG# ',
      '#GLGGvGGGGGvGvGGGvvGGvGGvvGGvGv#',
      '#vvvVvVvvVvvvvVvVVvVvvvVVVvvVvV#',
      ' #VaDa#VVDbabDDbaabD#V#DDaV#Db# ',
      '  #DaabbDaabDabDaDabbDbaabDD##  ',
      '   ##DbDDabDbDbbbbDabDbDD###    ',
      '     ####################       '
    ],
    marshal:[
      '          ##########          ',
      '      ####mmMMMMMMMM####      ',
      '   ###MMmmmmmmmmmMMMMMmm###   ',
      ' ##MMmmmhhhhhhhhhhhhhmMMmmm## ',
      '#Mmmhhhhhhhhhhhhhhhhhhhhmmmmh#',
      '#hhhhhhhhhhhhhhhhhhhhhhhhhhhH#',
      ' #hHHHHHHHHHHHllHHHHHHHHHHHH# ',
      '  #HHHHHHHHH#lyyl#HHHHHHHH#   ',
      '   #KKKyyyyylwwwwlyyyyyKKK#   ',
      '   #KKKKKoooylyylyoooKKKKK#   ',
      '   #ylllyyyyoyyyoyyyyyllly#   ',
      '    #oooyyyyyooooyyyyyooo#    ',
      '    #KKKKKKKKKKKKKKKKKKKK#    ',
      '     #KKKKKKmmmmmmmmmKKK#     ',
      '      ##################      '
    ],
    crest:[
      '               ########       ',
      '            ###ttttTTTT###    ',
      '           #tttTuuuuuTTTuu#   ',
      '          #ttTuUUUUUUUuuuuU#  ',
      '          #tTuU#######UUUuUU# ',
      '          #TuU#       ##UUU#  ',
      '           #yy#         ###   ',
      '        ###lyyo###            ',
      '      ##wwslyyosss##          ',
      '     #wwssdlyyodssss#         ',
      '    #wssdddlyyodddssd#        ',
      '   #wsssdddlyyoddddsdd#       ',
      '   #llyyyyylooyyyyyyyo#       ',
      '  #llyyoooylttlyoooyyyo#      ',
      '  #ooooooooyTTyoooooooo#      ',
      '   ##sd####oyyo####ds##       ',
      '   #ssd#   ####   #dss#       ',
      '    ###            ###        '
    ],
    miner:[
      '        ########        ',
      '     ###yyllyyyy###     ',
      '    #yyyllyyyooyyoo#    ',
      '   #yllyyyooyyyoyyoo#   ',
      '  #ylyyyy##ssss##yyoa#  ',
      '  #yyyyy#sdwwlwd#oyoa#  ',
      '  #bbbbbsdwwwwldsbabb#  ',
      '  #ddddd#sdwwldd#dddd#  ',
      ' ##yyyyyo##sssd##oooo## ',
      '#lllyyyyyyoooooaaaaaaab#',
      ' ###############d###### '
    ],
    crown:[
      '           ##           ',
      '  ##      #ll#      ##  ',
      ' #ll#    #lyyo#    #ll# ',
      ' #lyo#  #lyryyo#  #lyo# ',
      '  #lyo##lyrrryyo##lyo#  ',
      '  #lyyoolyrrryyoolyoa#  ',
      '   #yccyyoyryoyyccyo#   ',
      '   #yccyyaoyoayyccyo#   ',
      '   #oaaaoaaaaaaoaaao#   ',
      '   #llyyyyyyyyyyyyyo#   ',
      '   ##################   '
    ]
  };
  const palette={'#':'#382332',l:'#ffefa0',y:'#fbc64b',o:'#e98a2c',a:'#a6552e',b:'#754037',d:'#433340',s:'#9ba5b5',w:'#fffef0',r:'#ef3654',c:'#30d4cb'};
  Object.assign(palette,{L:'#c7ff52',G:'#76d427',v:'#34a134',V:'#15623c',D:'#b87041',R:'#971837',
    M:'#bcc8af',m:'#849679',h:'#596955',H:'#364138',K:'#171921',t:'#8bebff',T:'#3aa1fe',u:'#2359c7',U:'#132e75'});
  function paint(c,state,p,logo,full,hat,accessory) {
    const t=tau*p, wave=sin(t), bob=cos(t), ink='#171719';
    function group(x,y,angle,fn,sx=1,sy=sx) {
      c.save(); c.translate(x,y); c.rotate(angle); c.scale(sx,sy); fn(); c.restore();
    }
    function shape(d,fill,stroke,w=2) {
      if (fill) { c.fillStyle=fill; c.fill(d); }
      if (stroke) { c.strokeStyle=stroke; c.lineWidth=w; c.stroke(d); }
    }
    function oval(x,y,rx,ry,fill,stroke,w) {
      const d=new Path2D(); d.ellipse(x,y,rx,ry,0,0,tau); shape(d,fill,stroke,w);
    }
    const dot=(x,y,r,...style)=>oval(x,y,r,r,...style);
    function box(x,y,w,h,r,...style) {
      const d=new Path2D(); d.roundRect(x,y,w,h,r); shape(d,...style);
    }
    function line(color,w,...xy) {
      c.beginPath(); c.moveTo(xy[0],xy[1]);
      for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1]);
      c.strokeStyle=color; c.lineWidth=w; c.stroke();
    }
    const floor=(x,y,rx,ry=5,alpha=.10)=>oval(x,y,rx,ry,'rgba(38,38,50,'+alpha+')');
    // Gaze is expressed in eye radii. Both pupils track one target, with a slight convergence.
    function ball({x=184,y=103,scale=1,tilt=0,squash=1,gx=-.56,gy=.6,blink=.8,
                   image=logo,whole=full,shift=-6,eyesY=-14,hop=0}={}) {
      const pixels=Object.hasOwn(hats,hat)&&hats[hat];
      const custom=hat==='custom'&&accessory?.img?.naturalWidth;
      const styled=pixels||custom;
      const factor=(accessory?.size||100)/100;
      const rise=accessory?.offset||0;
      const spec=Object.hasOwn(gear,hat)&&gear[hat];
      const wHat=spec?spec.width:custom?Math.min(184,87*accessory.img.naturalWidth/accessory.img.naturalHeight):hat==='grove'?194:182;
      const hHat=spec?wHat*pixels.length/pixels[0].length:custom?wHat*accessory.img.naturalHeight/accessory.img.naturalWidth:
        hat==='grove'||hat==='crest'?87:hat==='marshal'?76:67;
      const topHat=-46-(spec?wHat*spec.brim/pixels[0].length:hHat)*factor+rise;
      if(styled){
        scale=Math.min(scale*.91,195/(87-topHat));
        y=Math.max(y+9,hop+9-topHat*scale);
      }
      floor(x, y+82*scale,(58-hop*.9)*scale,5*scale,.115-hop*.003);
      const close=1-.90*pulse(p,blink,.024);
      const breath=1+.011*sin(2*t);
      group(x,y-hop,tilt,()=>{
        dot(0,0,84,'#fff');
        if(image?.naturalWidth) {
          c.save();
          c.beginPath(); c.arc(0,0,84,0,tau); c.clip();
          const fit=whole?168:image===builtins.get(skins.openai)?174:131;
          const ratio=fit/Math.max(image.naturalWidth,image.naturalHeight);
          const w=image.naturalWidth*ratio,h=image.naturalHeight*ratio;
          c.drawImage(image,-w/2,-h/2,w,h);
          c.restore();
        }
        dot(0,0,84,null,'#c9cad1',1.7);
        if(custom){
          c.save();
          c.imageSmoothingEnabled=false;
          c.drawImage(accessory.img,-wHat*factor/2,topHat,wHat*factor,hHat*factor);
          c.restore();
        }else if(pixels){
          const dx=wHat*factor/pixels[0].length,dy=hHat*factor/pixels.length;
          const colors=spec?spec.palette:palette;
          const xOffset=spec?spec.x*factor:0;
          for(let row=0;row<pixels.length;row++){
            for(let col=0;col<pixels[row].length;col++){
              const fill=colors[pixels[row][col]];
              if(!fill)continue;
              c.fillStyle=fill;
              c.fillRect(xOffset+(col-pixels[0].length/2)*dx,topHat+row*dy,dx+.35,dy+.35);
            }
          }
          if(hat==='miner'){
            const cy=topHat+dy*6;
            const glow=c.createRadialGradient(0,cy,3,0,cy,32);
            glow.addColorStop(0,'#ffffde');glow.addColorStop(1,'#ffe18100');
            c.save();c.globalAlpha=.65+.12*wave;dot(0,cy,32,glow);c.restore();
          }
        }
        for (const side of [-1,1]) {
          const ex=shift+side*38+gx*2, ey=eyesY+gy*2;
          group(ex,ey,0,()=>{
            dot(0,0,20,'#fff','#c6c8d1',1.9);
            const dx=gx*8.7-side*.6,dy=gy*8.7,k=max(1,Math.hypot(dx,dy)/8.9);
            dot(dx/k,dy/k,10.3,ink);
          },1,close);
        }
      },scale/(squash*breath),scale*squash*breath);
    }

    c.lineCap='round'; c.lineJoin='round';
    switch(state) {
      case 'idle': {
        ball({x:150,y:109,scale:1.07,tilt:.046*wave,gx:-.22+.46*wave,
          gy:.08+.27*bob,shift:0,hop:3-3*bob,blink:.62});
        break;
      }
      case 'listening': {
        // Two strokes, a look back at the player, and a clean page.
        const a=ramp(p,.035,.24),b=ramp(p,.335,.546),d=ramp(p,.63,.765);
        const x=track(p,0,0,.035,0,.24,1,.26,1,.335,0,.546,.89,.565,.89,.63,0,.765,.59,.93,.59,1,0);
        const row=track(p,0,0,.26,0,.335,1,.56,1,.63,2,.93,2,1,0);
        const lift=pulse(p,.30,.053)+pulse(p,.596,.052)+ramp(p,.765,.807)*(1-ramp(p,.96,1));
        const look=pulse(p,.858,.105);
        ball({x:198,y:106,scale:.975,shift:-2,gx:-.91+.48*x+.5*look,gy:.46+.14*row-.81*look,
          tilt:-.115+.056*x+.09*look,hop:1.25-1.25*bob,blink:.58});
        floor(78,194,57);
        group(78,130,-.116+.014*wave,()=>{
          box(-54,-63,108,128,11,'#7065cf');
          box(-49,-59,99,115,7,'#fffefb','#e5e1f2',1.6);
          for(let i=-2;i<=2;i++){
            dot(19*i,-48,4.1,'#b5b1d2');
            line('#766f9f',5.3,19*i,-68,19*i,-49);
            line('#c2bfd9',2.4,19*i-1,-67,19*i-1,-51);
          }
          for(let j=0;j<3;j++){
            const y=-21+j*25;
            line('#e8e8f2',2.8,-35,y+5,35,y+5);
            const u=[a,b*.89,d*.59][j]*(1-ramp(p,.897,.998));
            if(u>0){
              const s=new Path2D();s.moveTo(-34,y);
              for(let v=0;v<=66*u;v+=1.1)s.lineTo(-34+v,y+2*sin(v*.52+j)+.96*sin(v*1.04));
              shape(s,null,'#636493',3.8);
            }
          }
          group(-34+66*x,-21+25*row-13*lift+2*sin(x*34),.60+.07*wave+.17*lift,()=>{
            shape(path('M0 1L-8 -19H8Z'),'#e3b686');shape(path('M0 1L-3.6 -7H3.6Z'),'#363042');
            box(-8,-84,16,65,2,'#ffbd31');
            box(-8,-97,16,16,5,'#ff9291');
            box(-8.5,-87,17,10,1,'#b7bcd0');
          });
        });
        break;
      }
      case 'reasoning': {
        const look=track(p,0,-.58,.2,-.82,.42,-.82,.51,-.18,.72,-.18,.82,-.58);
        ball({x:182,y:111,gx:look,gy:-.68,tilt:-.055+.045*wave,hop:2-2*bob,blink:.755});
        // A quiet thought bubble, no hands or facial overlays.
        group(72,58+2*wave,.018*wave,()=>{
          dot(40,55,5,'#b4aff7');dot(25,40,8,'#aaa4f1');
          shape(path('M-32 29C-61 29 -64 -9 -41 -15C-35 -42 -3 -47 14 -30C35 -36 49 -23 48 -7C68 8 51 29 36 29Z'),'#8c82e6');
          for(let i=0;i<3;i++){
            const u=pulse(p,.2+i*.18,.165);
            dot(-22+22*i,1-8*u,6.4+u,'#fff');
          }
        });
        break;
      }
      case 'webSearch': {
        const dx=11*wave,dy=7*sin(2*t);
        ball({x:197,shift:-2,gx:-.73+dx/60,gy:.49+dy/21,tilt:.064*wave,blink:.53});
        floor(78,192,54);
        group(78+dx,121+dy,.1*wave,()=>{
          line('#454775',18,-26,30,-55,61);
          dot(0,0,48,'#507be1');
          dot(0,0,39,'#c8efff');
          c.save();c.beginPath();c.arc(0,0,39,0,tau);c.clip();
          for(let i=-1;i<=1;i++){
            const arc=new Path2D();arc.moveTo(0,-40);arc.quadraticCurveTo(i*51-dx*1.5,0,0,40);
            shape(arc,null,'#6cb8ed',4);
          }
          oval(0,0,43,19,null,'#6cb8ed',4);line('#6cb8ed',4,-40,0,40,0);c.restore();
        });
        break;
      }
      case 'mcpToolCall': {
        const step=p*3,drive=ramp(step%1,0,.55),angle=drive-ramp(step%1,.55,1);
        ball({x:198,shift:-1,gx:-.79,gy:.61,tilt:-.055+.065*sin(3*t),squash:1-.023*sin(PI*drive),blink:.83});
        floor(79,196,58);
        group(73,142,(Math.floor(step)+drive)*PI/4,()=>{
          for(let i=0;i<8;i++)group(0,0,i*PI/4,()=>box(-10,-53,20,24,4,'#24a5af'));
          dot(0,0,42,'#24a5af');dot(0,0,28,'#b0ece9');
        });
        group(73,142,-.13+.78*angle,()=>{
          box(-10,-92,20,94,9,'#969fbc');
          shape(path('M-10 -70Q-37 -88 -11 -110V-92L0 -85L11 -92V-110Q37 -88 10 -70Z'),'#969fbc');
          dot(0,0,17,'#767e9b');dot(0,0,8,'#eef2fa');
        });
        break;
      }
      case 'completed': {
        const enter=ramp(p,0,.22),yes=pulse(p,.52,.19);
        ball({x:196,y:103,shift:-2,tilt:-.038+.032*yes,gx:-.76,gy:.52,blink:.74,squash:1-.026*yes,hop:3*yes});
        group(84,147+7*(1-enter),0,()=>{
          box(-70,-41,140,82,21,'#f6f8fb','#acb4c6',3);
          const a=ramp(p,.22,.35),b=ramp(p,.35,.57);
          if(a)line('#18af62',14,-32,0,-32+23*a,22*a);
          if(b)line('#18af62',14,-9,22,-9+43*b,22-46*b);
          if(!a)line('#9ea8bb',4,-46,-14,-46,14);
        },enter);
        break;
      }
    }
  }

  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  const visible = new IntersectionObserver(entries => {
    for (const e of entries) {
      e.target.inView=e.isIntersecting;
      e.target.sync();
    }
  });
  class AgentBall extends HTMLElement {
    static states = states;
    static skins = skins;
    static observedAttributes = ['state','skin','src','whole','paused','speed','motion','headwear'];
    constructor() {
      super();
      const root=this.attachShadow({mode:'open'});
      const css=new CSSStyleSheet();
      css.replaceSync(':host{display:inline-block;width:140px;aspect-ratio:25/18;vertical-align:middle}canvas{display:block;width:100%;height:100%}');
      root.adoptedStyleSheets=[css];
      root.append(document.createElement('canvas'));
      this.canvas=root.querySelector('canvas');
      this.ctx=this.canvas.getContext('2d');
      this.resize=new ResizeObserver(()=>this.draw());
      this.phase=reduce.matches ? .605 : 0;
      this.sync=this.sync.bind(this);
      this.draw=this.draw.bind(this);
      this.tick=this.tick.bind(this);
    }
    get state() {
      const value=this.getAttribute('state');
      return Object.hasOwn(states,value)?value:'reasoning';
    }
    set state(value) { this.setAttribute('state',value); }
    wear(value){
      const data=typeof value==='string'?{hat:value}:value;
      const img=data?.hat==='custom'&&data.image?.startsWith('data:image/png;base64,')?
        (this.accessory?.img?.src===data.image?this.accessory.img:skinImage(data.image)):null;
      this.accessory={size:data?.size,offset:data?.offset,img};
      if(img&&!img.complete)img.onload=this.draw;
      if(data?.hat)this.setAttribute('headwear',data.hat);
      else this.removeAttribute('headwear');
      this.draw();
    }
    connectedCallback() {
      this.setAttribute('role','img');
      visible.observe(this);
      this.resize.observe(this);
      reduce.addEventListener('change',this.sync);
      this.load();
      this.sync();
    }
    disconnectedCallback() {
      visible.unobserve(this);
      this.resize.disconnect();
      reduce.removeEventListener('change',this.sync);
      this.inView=false;
      this.sync();
    }
    attributeChangedCallback(name,old,value) {
      if (old===value || !this.isConnected) return;
      if (name==='state') this.phase=this.still ? .605 : 0;
      if (['skin','src'].includes(name)) this.load();
      this.sync();
    }
    get still() {
      return this.hasAttribute('paused') || (reduce.matches && this.getAttribute('motion')!=='allow');
    }
    load() {
      const source=k=>Object.hasOwn(skins,k)?skins[k]:null;
      const main=this.getAttribute('src') || (source(this.getAttribute('skin')) ?? skins.openai);
      this.logo=skinImage(main);
      for (const img of [this.logo]) {
        if(img && !img.complete) img.addEventListener('load',this.draw,{once:true});
      }
    }
    draw() {
      if (!this.isConnected) return;
      const w=Math.min(1800,Math.round(this.clientWidth*Math.max(2,devicePixelRatio||1)));
      if(!w)return;
      const h=Math.round(w*.72);
      if(w!==this.canvas.width || h!==this.canvas.height) { this.canvas.width=w; this.canvas.height=h; }
      const ctx=this.ctx;
      ctx.setTransform(w/300,0,0,h/216,0,0);
      ctx.clearRect(0,0,300,216);
      paint(ctx,this.state,this.phase,this.logo,this.hasAttribute('whole'),this.getAttribute('headwear'),this.accessory);
    }
    sync() {
      cancelAnimationFrame(this.frame);
      this.last=null;
      if(!this.isConnected)return;
      this.setAttribute('aria-label',states[this.state][0]);
      this.draw();
      if(this.inView && !this.still && !(this.state==='completed' && this.phase===1)) this.frame=requestAnimationFrame(this.tick);
    }
    tick(now) {
      if(this.last===null) this.last=now;
      const delta=now-this.last;
      if(delta>=(this.state==='idle'?65:31)) {
        const rate=Math.max(.1,Math.min(4,Number(this.getAttribute('speed'))||1));
        this.phase+=Math.min(100,delta)*rate/(states[this.state][1]*1000);
        if(this.state==='completed' && this.phase>=1){this.phase=1;this.draw();return}
        this.phase%=1;
        this.last=now;
        this.draw();
      }
      this.frame=requestAnimationFrame(this.tick);
    }
  }
  customElements.define('agent-ball',AgentBall);
})();
