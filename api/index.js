<!DOCTYPE html>
<html lang="th">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
<title>MC Store — Minecraft Addon Store</title>
<script src="https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800;900&family=Press+Start+2P&family=Noto+Sans+Thai:wght@400;500;600;700;800;900&display=swap" rel="stylesheet">
<link rel="icon" href="/icon.svg" type="image/svg+xml">
<style>
  :root{
    --bg:#0a0e14; --glass:rgba(255,255,255,.05); --glass2:rgba(255,255,255,.08);
    --border:rgba(255,255,255,.09); --border-glow:rgba(0,230,118,.45);
    --primary:#00e676; --primary-dim:rgba(0,230,118,.14);
    --accent:#a78bfa; --accent-dim:rgba(167,139,250,.16);
    --gold:#fbbf24; --gold-dim:rgba(251,191,36,.14);
    --danger:#ff5c5c; --danger-dim:rgba(255,92,92,.14);
    --pink:#ff5ca8; --pink-dim:rgba(255,92,168,.16);
    --cyan:#22d3ee; --cyan-dim:rgba(34,211,238,.16);
    --orange:#fb923c; --orange-dim:rgba(251,146,60,.16);
    --blue:#60a5fa; --blue-dim:rgba(96,165,250,.16);
    --text:#f4f7fb; --muted:#8a94a6; --r:16px;
    --safe-top:env(safe-area-inset-top); --safe-bottom:env(safe-area-inset-bottom);
  }
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent}
  html{scroll-behavior:smooth}
  body{margin:0;font-family:'Noto Sans Thai','Inter',sans-serif;background:var(--bg);color:var(--text);min-height:100vh;line-height:1.6;
    background-image:radial-gradient(60% 40% at 15% 0%,rgba(0,230,118,.08),transparent 60%),
                     radial-gradient(50% 35% at 85% 10%,rgba(167,139,250,.08),transparent 60%),
                     radial-gradient(40% 30% at 50% 100%,rgba(255,92,168,.06),transparent 60%);
    background-size:200% 200%;
    animation: gradientShift 15s ease infinite;
    overflow-x:hidden;-webkit-font-smoothing:antialiased}
  button{font-family:inherit;cursor:pointer;touch-action:manipulation}
  ::-webkit-scrollbar{width:6px}::-webkit-scrollbar-thumb{background:linear-gradient(180deg,var(--primary),var(--accent));border-radius:3px}

  @keyframes riseIn{from{opacity:0;transform:translateY(34px)}to{opacity:1;transform:none}}
  .fade-up{opacity:0;animation:riseIn .8s cubic-bezier(.16,1,.3,1) forwards}
  .d1{animation-delay:.08s}.d2{animation-delay:.18s}.d3{animation-delay:.28s}.d4{animation-delay:.38s}.d5{animation-delay:.5s}
  .reveal{opacity:0;transform:translateY(34px)}
  .reveal.visible{animation:riseIn .7s cubic-bezier(.16,1,.3,1) both}

  header{position:sticky;top:0;z-index:50;display:flex;align-items:center;justify-content:space-between;gap:12px;
    height:calc(64px + var(--safe-top));padding:0 22px;padding-top:var(--safe-top);
    background:rgba(10,14,20,.72);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);
    border-bottom:1px solid var(--border);animation:slideDown .5s cubic-bezier(.16,1,.3,1)}
  @keyframes slideDown{from{transform:translateY(-100%)}to{transform:none}}

  .menu-wrap{position:relative;flex-shrink:0}
  .logo{background:none;border:none;color:var(--text);display:flex;align-items:center;gap:12px;
    font-family:'Press Start 2P';font-size:.78rem;letter-spacing:1px;white-space:nowrap;padding:6px 8px;border-radius:14px;transition:.25s}
  .logo:hover{background:var(--glass)}
  .logo-tile{width:38px;height:38px;border-radius:12px;display:grid;place-items:center;font-size:1.1rem;
    background:linear-gradient(135deg,var(--primary),var(--accent));border:1px solid var(--border-glow);box-shadow:0 0 18px rgba(0,230,118,.25);
    animation: slowSpin 8s linear infinite}
  @keyframes slowSpin{0%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}
  .caret{display:none;font-family:'Inter';font-size:.65rem;color:var(--muted);transition:.3s;margin-left:2px}
  .logo.open .caret{transform:rotate(180deg)}

  .dropdown{position:absolute;top:calc(100% + 10px);left:0;min-width:240px;
    background:rgba(18,22,29,.96);backdrop-filter:blur(24px);-webkit-backdrop-filter:blur(24px);
    border:1px solid var(--border);border-radius:16px;padding:8px;
    opacity:0;transform:translateY(-8px) scale(.97);pointer-events:none;transition:.3s cubic-bezier(.16,1,.3,1);box-shadow:0 20px 40px rgba(0,0,0,.6);z-index:120}
  .dropdown.active{opacity:1;transform:none;pointer-events:auto}
  .dropdown::before{content:'';position:absolute;top:-6px;left:18px;width:12px;height:12px;
    background:rgba(18,22,29,.96);border-left:1px solid var(--border);border-top:1px solid var(--border);transform:rotate(45deg)}
  .dropdown button{display:flex;align-items:center;gap:10px;width:100%;background:transparent;border:none;color:var(--muted);padding:12px 14px;border-radius:10px;font-weight:600;font-size:.88rem;transition:.2s;text-align:left}
  .dropdown button:hover{background:var(--glass);color:var(--text)}
  .dd-divider{height:1px;background:var(--border);margin:6px 8px}

  nav{display:flex;gap:4px;background:var(--glass);padding:5px;border-radius:14px;border:1px solid var(--border);overflow-x:auto}
  nav button{border:none;background:transparent;color:var(--muted);padding:9px 18px;border-radius:10px;font-weight:600;font-size:.85rem;transition:.25s;white-space:nowrap}
  nav button.active{background:var(--primary-dim);color:var(--primary)}
  .header-right{display:flex;gap:10px;align-items:center;flex-shrink:0}
  .auth-btn{border:1px solid var(--border);background:var(--glass);color:var(--text);padding:10px 16px;border-radius:14px;font-weight:700;font-size:.82rem;transition:.25s;max-width:170px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .auth-btn:hover{border-color:var(--border-glow)}
  .auth-btn.logged{border-color:rgba(167,139,250,.4);color:var(--accent);background:var(--accent-dim)}
  .cart-btn{position:relative;display:flex;align-items:center;gap:8px;border:1px solid var(--border);background:var(--glass);
    color:var(--text);padding:10px 16px;border-radius:14px;font-weight:700;font-size:.82rem;transition:.25s}
  .cart-btn:hover{border-color:var(--border-glow);box-shadow:0 0 20px rgba(0,230,118,.15)}
  .cart-count{position:absolute;top:-8px;right:-8px;min-width:20px;height:20px;border-radius:50%;background:var(--primary);
    color:#00160a;font-size:.7rem;font-weight:800;display:none;align-items:center;justify-content:center;padding:0 5px;animation:pop .4s cubic-bezier(.68,-.55,.265,1.55)}
  @keyframes pop{0%{transform:scale(0)}70%{transform:scale(1.3)}100%{transform:scale(1)}}

  main{max-width:900px;margin:0 auto;padding:0 20px 90px}
  .view{display:none;animation:enter .5s cubic-bezier(.16,1,.3,1)}
  .view.active{display:block}
  @keyframes enter{from{opacity:0}to{opacity:1}}

  /* --- INTRO PAGE STYLES --- */
  #introView{position:fixed;inset:0;z-index:100;background:var(--bg);overflow-y:auto;overflow-x:hidden}
  .intro-hero{min-height:100vh;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;padding:120px 20px 80px;position:relative}
  .hero-orb{position:absolute;border-radius:50%;filter:blur(100px);opacity:.5;animation:orb 15s ease-in-out infinite;pointer-events:none}
  .hero-orb-1{width:400px;height:400px;background:var(--primary);top:-150px;left:-150px;animation-delay:0s}
  .hero-orb-2{width:350px;height:350px;background:var(--accent);bottom:-100px;right:-100px;animation-delay:5s}
  .hero-orb-3{width:300px;height:300px;background:var(--pink);top:50%;left:50%;transform:translate(-50%,-50%);animation-delay:10s;opacity:.3}
  .hero-orb-4{width:250px;height:250px;background:var(--cyan);bottom:20%;left:20%;animation-delay:2.5s;opacity:.25}
  @keyframes orb{0%,100%{transform:translate(0,0) scale(1)}33%{transform:translate(30px,-30px) scale(1.1)}66%{transform:translate(-20px,20px) scale(.9)}}
  .hero-icon{font-size:5rem;margin-bottom:24px;animation:float 6s ease-in-out infinite;filter:drop-shadow(0 0 40px rgba(0,230,118,.5))}
  @keyframes float{0%,100%{transform:translateY(0)}50%{transform:translateY(-20px)}}
  .hero-title{font-family:'Press Start 2P';font-size:clamp(1.8rem,8vw,3.5rem);margin:0 0 20px;letter-spacing:2px;
    background:linear-gradient(135deg,var(--primary),var(--accent),var(--pink));-webkit-background-clip:text;-webkit-text-fill-color:transparent;
    line-height:1.3;text-shadow:0 0 60px rgba(0,230,118,.3)}
  .hero-subtitle{font-size:1.25rem;color:var(--muted);max-width:600px;margin:0 auto 40px;line-height:1.8}
  .hero-cta{display:flex;gap:16px;flex-wrap:wrap;justify-content:center;margin-bottom:60px}
  .btn-hero{padding:16px 32px;border-radius:16px;font-weight:800;font-size:1rem;transition:all .3s;display:inline-flex;align-items:center;gap:10px;border:none;cursor:pointer}
  .btn-hero-primary{background:linear-gradient(135deg,var(--primary),var(--accent),var(--pink),var(--cyan));background-size:300% 300%;color:#00160a;box-shadow:0 10px 40px rgba(0,230,118,.4);animation:rainbowGlow 6s ease infinite}
  .btn-hero-primary:hover{transform:translateY(-4px);box-shadow:0 20px 60px rgba(0,230,118,.5)}
  .btn-hero-secondary{background:var(--glass);color:var(--text);border:2px solid var(--border)}
  .btn-hero-secondary:hover{border-color:var(--cyan);background:var(--glass2);box-shadow:0 0 20px rgba(34,211,238,.2)}
  .hero-scroll{position:absolute;bottom:40px;left:50%;transform:translateX(-50%);color:var(--muted);display:flex;flex-direction:column;align-items:center;gap:8px;animation:bounce 2s infinite}
  @keyframes bounce{0%,100%{transform:translateX(-50%) translateY(0)}50%{transform:translateX(-50%) translateY(10px)}}
  
  .intro-section{padding:100px 20px;max-width:1200px;margin:0 auto}
  .section-title{text-align:center;margin-bottom:60px}
  .section-title h2{font-size:2.2rem;font-weight:900;margin:0 0 16px;background:linear-gradient(135deg,var(--text),var(--muted));-webkit-background-clip:text;-webkit-text-fill-color:transparent}
  .section-title p{color:var(--muted);font-size:1.1rem;max-width:600px;margin:0 auto}
  .features-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:24px}
  .feature-card{background:linear-gradient(180deg,var(--glass2),var(--glass));border:1px solid var(--border);border-radius:24px;padding:32px;transition:all .4s;position:relative;overflow:hidden}
  .feature-card::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,var(--primary),var(--accent));transform:scaleX(0);transition:transform .4s}
  .feature-card:hover{transform:translateY(-8px);border-color:var(--border-glow);box-shadow:0 20px 60px rgba(0,0,0,.4)}
  .feature-card:hover::before{transform:scaleX(1)}
  .feature-icon{width:64px;height:64px;border-radius:16px;display:grid;place-items:center;font-size:2rem;margin-bottom:20px;background:var(--primary-dim);border:1px solid var(--border-glow)}
  .feature-card h3{font-size:1.3rem;font-weight:800;margin:0 0 12px}
  .feature-card p{color:var(--muted);line-height:1.7;margin:0}
  .feature-card:nth-child(1) .feature-icon{background:var(--primary-dim);border-color:var(--primary);}
  .feature-card:nth-child(2) .feature-icon{background:var(--cyan-dim);border-color:var(--cyan);}
  .feature-card:nth-child(3) .feature-icon{background:var(--accent-dim);border-color:var(--accent);}
  .feature-card:nth-child(4) .feature-icon{background:var(--pink-dim);border-color:var(--pink);}
  .feature-card:nth-child(5) .feature-icon{background:var(--gold-dim);border-color:var(--gold);}
  .feature-card:nth-child(6) .feature-icon{background:var(--orange-dim);border-color:var(--orange);}
  .feature-card:hover .feature-icon{animation:iconBounce 0.5s ease}
  @keyframes iconBounce{0%,100%{transform:translateY(0)}50%{transform:translateY(-8px)}}
  .steps-container{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:32px;margin-top:60px}
  .step-card{text-align:center;padding:40px 24px;border-radius:24px;background:var(--glass);border:1px solid var(--border);position:relative;transition:all .3s}
  .step-card:hover{transform:translateY(-4px);border-color:var(--border-glow)}
  .step-number{width:60px;height:60px;border-radius:50%;background:linear-gradient(135deg,var(--primary),var(--accent));display:grid;place-items:center;font-size:1.5rem;font-weight:900;color:#071018;margin:0 auto 20px}
  .step-card h3{font-size:1.2rem;font-weight:800;margin:0 0 12px}
  .step-card p{color:var(--muted);font-size:.95rem;line-height:1.6;margin:0}
  .stats-section{background:linear-gradient(180deg,var(--glass2),transparent);padding:80px 20px}
  .stats-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:32px;max-width:1000px;margin:0 auto}
  .stat-card{text-align:center;padding:32px;border-radius:20px;background:var(--glass);border:1px solid var(--border)}
  .stat-value{font-size:3rem;font-weight:900;color:var(--primary);margin-bottom:8px;text-shadow:0 0 30px rgba(0,230,118,.4)}
  .stat-card:nth-child(2) .stat-value{color:var(--accent);text-shadow:0 0 30px rgba(167,139,250,.4);}
  .stat-card:nth-child(3) .stat-value{color:var(--cyan);text-shadow:0 0 30px rgba(34,211,238,.4);}
  .stat-card:nth-child(4) .stat-value{color:var(--pink);text-shadow:0 0 30px rgba(255,92,168,.4);}
  .stat-label{color:var(--muted);font-size:1rem;font-weight:600}
  .featured-preview{padding:100px 20px}
  .preview-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:20px;margin-top:40px}
  .community-cta{padding:100px 20px;text-align:center;background:linear-gradient(180deg,transparent,var(--glass2))}
  .cta-box{max-width:700px;margin:0 auto;padding:60px 40px;border-radius:32px;background:linear-gradient(135deg,var(--primary-dim),var(--accent-dim),var(--pink-dim));border:1px solid var(--border)}
  .cta-box h2{font-size:2rem;font-weight:900;margin:0 0 16px}
  .cta-box p{color:var(--muted);font-size:1.1rem;margin:0 0 32px}
  .hide-intro{position:fixed;top:calc(env(safe-area-inset-top) + 40px);right:20px;z-index:101;background:var(--glass);border:1px solid var(--border);color:var(--muted);padding:10px 16px;border-radius:12px;font-size:.85rem;cursor:pointer;transition:all .3s}
  .hide-intro:hover{color:var(--text);border-color:var(--border-glow)}
  
  .landing{position:fixed;inset:0;z-index:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-start;text-align:center;overflow:hidden;padding-top:calc(64px + var(--safe-top));pointer-events:none;will-change:opacity}
  .landing-orb{position:absolute;border-radius:50%;filter:blur(90px);opacity:.4;animation:orb 12s ease-in-out infinite;pointer-events:none}
  .orb1{width:360px;height:360px;background:var(--primary);top:-100px;left:-100px}
  .orb2{width:320px;height:320px;background:var(--accent);bottom:-80px;right:-80px;animation-delay:4s}
  .orb3{width:280px;height:280px;background:var(--pink);top:40%;left:60%;animation-delay:2s}
  .orb4{width:250px;height:250px;background:var(--cyan);bottom:20%;left:20%;animation-delay:6s}
  .store-content{position:relative;z-index:1;padding-top:16px}
  .toolbar{display:flex;gap:12px;align-items:center;margin-bottom:14px;position:sticky;top:calc(64px + var(--safe-top));z-index:40;
    background:rgba(10,14,20,.88);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
    padding:10px 6px;border-radius:14px;box-shadow:0 8px 24px rgba(0,0,0,.35)}
  .grid { display: grid; grid-template-columns: 1fr; gap: 12px; width: 100%; }
  .card { background: linear-gradient(180deg, var(--glass2), var(--glass)); border: 1px solid var(--border); border-radius: var(--r); overflow: hidden; backdrop-filter: blur(14px); transition: transform .35s cubic-bezier(.16,1,.3,1), border-color .3s, box-shadow .3s; display: flex; flex-direction: row; align-items: stretch; min-height: 130px; cursor: pointer; max-width: 100%; position: relative; }
  .card::before { content:''; position:absolute; top:0; left:0; right:0; height:2px; background: linear-gradient(90deg, var(--primary), var(--accent), var(--pink), var(--cyan)); background-size:300% 100%; animation: borderFlow 3s linear infinite; opacity:0; transition: opacity .3s; z-index:2; }
  .card:hover::before { opacity:1; }
  @keyframes borderFlow { 0%{background-position:0% 50%} 100%{background-position:300% 50%} }
  .card:hover { transform: translateY(-6px) scale(1.01); border-color: var(--cyan); box-shadow: 0 22px 44px rgba(0,0,0,.5), 0 0 32px rgba(34,211,238,.2); }
  .thumb { width: 140px; height: 100%; aspect-ratio: auto; display: grid; place-items: center; font-size: 2.5rem; position: relative; overflow: hidden; background: linear-gradient(160deg, #122036, #0a1220); flex-shrink: 0; border-radius: var(--r) 0 0 var(--r); }
  .card-body { padding: 16px 18px; flex: 1; display: flex; flex-direction: column; justify-content: space-between; min-width: 0; gap: 6px; }
  .title-row { display: flex; align-items: center; gap: 8px; flex-wrap: wrap; }
  .title-row h3 { margin: 0; font-size: 1.05rem; font-weight: 800; letter-spacing: -.01em; line-height: 1.3; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; flex: 1; min-width: 0; }
  .creator { color: var(--muted); font-size: .82rem; margin: 0; display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical; overflow: hidden; line-height: 1.4; }
  .card-foot { display: flex; justify-content: space-between; align-items: center; margin-top: auto; padding-top: 10px; gap: 10px; flex-wrap: wrap; }
  .price { font-weight: 900; color: var(--primary); font-size: 1.1rem; text-shadow: 0 0 16px rgba(0,230,118,.35); white-space: nowrap; display: flex; align-items: center; gap: 6px; }
  .detail-cat { background: var(--accent-dim); color: var(--accent); border: 1px solid rgba(167,139,250,.3); padding: 3px 10px; border-radius: 100px; font-size: .65rem; font-weight: 800; white-space: nowrap; flex-shrink: 0; }
  .fallback { font-size: 2.5rem; opacity: 0.5; }
  .cat-tag { position: absolute; bottom: 8px; left: 8px; background: var(--primary-dim); color: var(--primary); border: 1px solid var(--border-glow); padding: 3px 10px; border-radius: 100px; font-size: 0.65rem; font-weight: 800; z-index: 2; }
  .card .btn { flex-shrink: 0; white-space: nowrap; }
  .btn{border:none;border-radius:12px;font-weight:700;font-size:.85rem;padding:10px 18px;transition:.25s;display:inline-flex;align-items:center;gap:8px;justify-content:center;position:relative;overflow:hidden}
  .btn-primary{background:linear-gradient(135deg,var(--primary),var(--accent));color:#00160a;box-shadow:0 6px 22px rgba(0,230,118,.3)}
  .btn-primary:hover{transform:translateY(-2px);box-shadow:0 10px 30px rgba(0,230,118,.45)}
  .btn-primary::after{content:'';position:absolute;top:0;left:-100%;width:100%;height:100%;background:linear-gradient(90deg,transparent,rgba(255,255,255,0.3),transparent);transition:left 0.6s}
  .btn-primary:hover::after{left:100%}
  .btn-primary:active{transform:scale(.97)}
  .btn-primary:disabled{opacity:.5;cursor:not-allowed;transform:none}
  .btn-ghost{background:var(--glass);color:var(--text);border:1px solid var(--border)}
  .btn-ghost:hover{border-color:var(--cyan);box-shadow:0 0 15px rgba(34,211,238,.2)}
  .btn-sm{padding:8px 14px;font-size:.8rem;border-radius:10px}
  .btn-edit{background:var(--accent-dim);color:var(--accent);border:1px solid rgba(167,139,250,.3);padding:6px 12px;border-radius:10px;font-weight:700;font-size:.75rem}
  .btn-danger{background:var(--danger-dim);color:var(--danger);border:1px solid rgba(255,92,92,.3);padding:6px 12px;border-radius:10px;font-weight:700;font-size:.75rem}
  .search{flex:1;position:relative;min-width:0}
  .search input{width:100%;padding:12px 16px 12px 42px;background:var(--glass);border:1px solid var(--border);border-radius:14px; color:var(--text);font-family:inherit;font-size:.9rem;outline:none;transition:.25s}
  .search input:focus{border-color:var(--border-glow);box-shadow:0 0 0 3px var(--primary-dim)}
  .search::before{content:'🔍';position:absolute;left:14px;top:50%;transform:translateY(-50%);font-size:.85rem;opacity:.6}
  .search-clear{position:absolute;right:10px;top:50%;transform:translateY(-50%) scale(.8);width:28px;height:28px;border-radius:50%; background:var(--glass2);border:1px solid var(--border);color:var(--muted);font-size:.72rem;display:grid;place-items:center; opacity:0;pointer-events:none;transition:.25s;z-index:2}
  .search-clear:hover{color:var(--danger);border-color:rgba(255,92,92,.4);transform:translateY(-50%) scale(1.1)}
  .search.has-text .search-clear{opacity:1;pointer-events:auto;transform:translateY(-50%) scale(1)}
  .search.has-text input{padding-right:46px}
  .sort-select{background:var(--glass);border:1px solid var(--border);color:var(--text);padding:12px 14px;border-radius:14px; font-family:inherit;font-size:.82rem;font-weight:600;outline:none;transition:.25s;flex-shrink:0;width:auto;max-width:46vw}
  .sort-select:focus{border-color:var(--border-glow)}
  .sort-select option{background:#0c0f15}
  .chips{display:flex;gap:8px;overflow-x:auto;padding:2px 2px 8px;scrollbar-width:none;margin-bottom:14px}
  .chips::-webkit-scrollbar{display:none}
  .chip{border:1px solid var(--border);background:var(--glass);color:var(--muted);padding:9px 18px;border-radius:100px;font-size:.8rem;font-weight:700;transition:.25s;white-space:nowrap;flex-shrink:0}
  .chip.active{background:var(--primary-dim);color:var(--primary);border-color:var(--border-glow);box-shadow:0 0 16px rgba(0,230,118,.15)}
  .chip[data-cat="Addons"].active{background:var(--cyan-dim);color:var(--cyan);border-color:rgba(34,211,238,.4);}
  .chip[data-cat="Worlds"].active{background:var(--accent-dim);color:var(--accent);border-color:rgba(167,139,250,.4);}
  .chip[data-cat="Items"].active{background:var(--pink-dim);color:var(--pink);border-color:rgba(255,92,168,.4);}
  .chip[data-cat="Textures"].active{background:var(--gold-dim);color:var(--gold);border-color:rgba(251,191,36,.4);}
  .chip[data-cat="Other"].active{background:var(--orange-dim);color:var(--orange);border-color:rgba(251,146,60,.4);}
  .stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(160px,1fr));gap:14px;margin-bottom:24px}
  .stat{background:linear-gradient(180deg,var(--glass2),var(--glass));border:1px solid var(--border);border-radius:18px;padding:18px 20px;backdrop-filter:blur(14px)}

  .analytics-grid{display:grid;grid-template-columns:minmax(0,1.5fr) minmax(280px,1fr);gap:18px;margin:0 0 22px}
  .analytics-card{background:linear-gradient(180deg,var(--glass2),var(--glass));border:1px solid var(--border);border-radius:20px;padding:20px;backdrop-filter:blur(10px)}
  .analytics-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:16px}.analytics-head h3{margin:0;font-size:1rem}.analytics-sub{color:var(--muted);font-size:.75rem}
  .chart{height:190px;display:flex;align-items:flex-end;gap:10px;padding:14px 4px 4px;border-top:1px solid var(--border)}
  .bar-wrap{height:100%;flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:7px;min-width:0}.bar{width:min(30px,72%);min-height:3px;border-radius:7px 7px 3px 3px;background:linear-gradient(180deg,var(--primary),var(--accent));transition:height .35s ease}.bar-label{font-size:.65rem;color:var(--muted);white-space:nowrap}.bar-value{font-size:.62rem;color:var(--text);min-height:12px}
  .top-products{display:flex;flex-direction:column;gap:8px}.top-product{display:grid;grid-template-columns:28px minmax(0,1fr) auto;align-items:center;gap:10px;padding:10px;border:1px solid var(--border);border-radius:12px;background:rgba(255,255,255,.02)}.top-rank{font-weight:900;color:var(--primary)}.top-name{font-size:.8rem;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.top-meta{font-size:.68rem;color:var(--muted);margin-top:2px}.top-revenue{font-size:.75rem;font-weight:800;color:var(--accent);white-space:nowrap}
  @media(max-width:820px){.analytics-grid{grid-template-columns:1fr}.chart{height:170px;gap:6px}}
  .stat .label{color:var(--muted);font-size:.72rem;font-weight:700;text-transform:uppercase;letter-spacing:.07em}
  .stat .num{font-size:1.55rem;font-weight:900;margin:6px 0 2px}
  .stat .delta{font-size:.75rem;font-weight:700;color:var(--primary)}
  .stat .delta.purple{color:var(--accent)}
  .stat:nth-child(1) .num{color:var(--primary);}
  .stat:nth-child(2) .num{color:var(--accent);}
  .stat:nth-child(3) .num{color:var(--cyan);}
  .spark{width:100%;height:42px;margin-top:8px}
  .studio-head{display:flex;justify-content:space-between;align-items:center;margin-bottom:16px;gap:12px;flex-wrap:wrap}
  .studio-head h2{margin:0;font-size:1.2rem;font-weight:900}
  .dropzone{border:1.5px dashed rgba(255,255,255,.22);border-radius:20px;padding:38px 20px;text-align:center;background:var(--glass);transition:.3s;margin-bottom:22px;cursor:pointer}
  .dropzone .dz-icon{font-size:2.3rem;display:block;margin-bottom:10px;transition:.3s}
  .dropzone h3{margin:0 0 6px;font-weight:800}
  .dropzone p{color:var(--muted);font-size:.8rem;margin:0}
  .dropzone.drag{border-color:var(--accent);background:var(--accent-dim);box-shadow:0 0 40px rgba(167,139,250,.2) inset}
  .dropzone.drag .dz-icon{transform:scale(1.2)}
  .manage{background:linear-gradient(180deg,var(--glass2),var(--glass));border:1px solid var(--border);border-radius:var(--r);backdrop-filter:blur(14px);overflow:hidden}
  .m-row{display:flex;align-items:center;gap:14px;padding:15px 20px;border-bottom:1px solid var(--border);transition:.2s;flex-wrap:wrap}
  .m-row:last-child{border-bottom:none}
  .m-row:hover{background:rgba(255,255,255,.03)}
  .m-avatar{width:46px;height:46px;border-radius:12px;display:grid;place-items:center;font-size:1.3rem;flex-shrink:0;overflow:hidden;background:linear-gradient(160deg,#122036,#0a1220)}
  .m-info{flex:1;min-width:140px}
  .m-info b{display:block;font-size:.9rem}
  .m-info span{color:var(--muted);font-size:.75rem}
  .badge{padding:5px 12px;border-radius:100px;font-size:.7rem;font-weight:800;white-space:nowrap}
  .badge.pub{background:var(--primary-dim);color:var(--primary);border:1px solid rgba(0,230,118,.3)}
  .m-actions{display:flex;gap:8px}
  .media-manager{margin-top:12px;border:1px solid var(--border);border-radius:14px;padding:14px;background:var(--glass)}
  .media-manager h4{margin:0 0 10px;font-size:.82rem;font-weight:800;color:var(--muted)}
  .media-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(90px,1fr));gap:8px;margin-bottom:12px}
  .media-item{position:relative;aspect-ratio:16/10;border-radius:10px;overflow:hidden;border:1px solid var(--border);background:#0a0d14}
  .media-item img{width:100%;height:100%;object-fit:cover}
  .media-item .media-del{position:absolute;top:4px;right:4px;width:22px;height:22px;border-radius:50%;background:rgba(0,0,0,.7); border:1px solid rgba(255,92,92,.5);color:var(--danger);font-size:.6rem;display:grid;place-items:center;transition:.2s}
  .media-item .media-del:hover{background:var(--danger);color:#fff}
  .yt-add{display:flex;gap:8px;margin-top:8px}
  .yt-add input{flex:1;padding:10px 12px;font-size:.82rem}
  .detail-modal .modal-box{max-width:760px;padding:0;overflow-y:auto;overflow-x:hidden}
  .gallery{position:relative;width:100%;aspect-ratio:16/9;background:#0a0d14;overflow:hidden}
  .gallery-main{width:100%;height:100%;position:relative}
  .gallery-main img{width:100%;height:100%;object-fit:cover}
  .gallery-main iframe{width:100%;height:100%;border:none}
  .gallery-main .g-empty{width:100%;height:100%;display:grid;place-items:center;font-size:4rem;color:var(--muted);opacity:.3}
  .gallery-nav{position:absolute;top:50%;transform:translateY(-50%);width:36px;height:36px;border-radius:50%;background:rgba(0,0,0,.6); backdrop-filter:blur(6px);border:1px solid var(--border);color:#fff;font-size:.8rem;display:grid;place-items:center;transition:.25s;z-index:4}
  .gallery-nav:hover{background:rgba(0,0,0,.85);border-color:var(--border-glow)}
  .gallery-nav.prev{left:10px}
  .gallery-nav.next{right:10px}
  .gallery-strip{display:flex;gap:8px;padding:12px 16px;overflow-x:auto;scrollbar-width:none;background:rgba(0,0,0,.3);border-bottom:1px solid var(--border)}
  .gallery-strip::-webkit-scrollbar{display:none}
  .g-thumb{width:60px;height:42px;border-radius:8px;overflow:hidden;flex-shrink:0;border:2px solid transparent;cursor:pointer;transition:.2s;position:relative}
  .g-thumb.active{border-color:var(--primary);box-shadow:0 0 12px rgba(0,230,118,.3)}
  .g-thumb img{width:100%;height:100%;object-fit:cover}
  .g-thumb .g-play{position:absolute;inset:0;display:grid;place-items:center;background:rgba(0,0,0,.5);color:#fff;font-size:.7rem}
  .detail-body{padding:20px 22px 26px}
  .detail-body h2{margin:0 0 10px;font-size:1.35rem;font-weight:900;line-height:1.3}
  .detail-meta{display:flex;gap:10px;align-items:center;margin-bottom:16px;flex-wrap:wrap}
  .detail-price{font-weight:900;font-size:1.2rem;color:var(--primary);text-shadow:0 0 16px rgba(0,230,118,.35)}
  .owned-tag{background:var(--accent-dim);color:var(--accent);border:1px solid rgba(167,139,250,.3);padding:5px 14px;border-radius:100px;font-size:.75rem;font-weight:800}
  .detail-actions{display:flex;gap:10px;flex-wrap:wrap;margin-bottom:6px}
  .detail-actions .btn{flex:1}
  .detail-section{border-top:1px solid var(--border);margin-top:18px;padding-top:16px}
  .detail-section h4{margin:0 0 12px;font-size:.92rem;font-weight:800;color:var(--text)}
  .detail-desc{color:var(--muted);font-size:.9rem;line-height:1.8;word-break:break-word}
  .detail-desc p{margin:0 0 12px}
  .detail-desc p:last-child{margin-bottom:0}
  .desc-list{margin:0 0 12px;padding-left:18px;display:flex;flex-direction:column;gap:6px}
  .desc-list li{color:var(--muted);font-size:.9rem;line-height:1.6}
  .desc-list li::marker{color:var(--primary)}
  .profile-card{background:linear-gradient(180deg,var(--glass2),var(--glass));border:1px solid var(--border);border-radius:var(--r);padding:22px;backdrop-filter:blur(14px);margin-bottom:16px}
  .p-head{display:flex;align-items:center;gap:16px;margin-bottom:18px}
  .p-avatar{width:64px;height:64px;border-radius:20px;background:linear-gradient(135deg,var(--primary),var(--accent),var(--pink));display:grid;place-items:center;font-size:1.8rem;font-weight:900;color:#071018;flex-shrink:0}
  .p-head h3{margin:0 0 6px;font-size:1.2rem;font-weight:900}
  .role-badge{padding:5px 14px;border-radius:100px;font-size:.72rem;font-weight:800}
  .role-badge.creator{background:var(--primary-dim);color:var(--primary);border:1px solid rgba(0,230,118,.3)}
  .role-badge.member{background:var(--accent-dim);color:var(--accent);border:1px solid rgba(167,139,250,.3)}
  .p-rows{display:flex;flex-direction:column;border-top:1px solid var(--border);margin-bottom:18px}
  .p-row{display:flex;justify-content:space-between;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);font-size:.88rem}
  .p-row span{color:var(--muted);flex-shrink:0}
  .p-row b{font-weight:700;text-align:right;word-break:break-all}
  .p-row b.ok{color:var(--primary)}
  .upgrade-card{background:linear-gradient(180deg,var(--accent-dim),var(--glass));border:1px solid rgba(167,139,250,.3);border-radius:var(--r);padding:22px;text-align:center}
  .upgrade-card h3{margin:0 0 8px;font-weight:900}
  .upgrade-card p{color:var(--muted);font-size:.88rem;margin:0 0 16px}
  .role-pick{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .role-opt{border:1px solid var(--border);background:var(--glass);color:var(--muted);padding:12px;border-radius:12px;font-weight:700;font-size:.85rem;transition:.25s}
  .role-opt.active{border-color:var(--border-glow);color:var(--primary);background:var(--primary-dim)}
  .terms-check{display:flex;align-items:flex-start;gap:10px;font-size:.82rem;color:var(--muted);font-weight:500;text-transform:none;letter-spacing:0;margin-top:4px}
  .terms-check input{width:auto;margin-top:2px;accent-color:var(--primary)}
  .terms-check a{color:var(--accent);cursor:pointer;text-decoration:underline}
  .terms-body{color:var(--muted);font-size:.88rem;line-height:1.8}
  .terms-body h4{color:var(--text);margin:14px 0 6px}
  .terms-body p{margin:0 0 8px}
  .overlay{position:fixed;inset:0;background:rgba(0,0,0,.55);backdrop-filter:blur(4px);opacity:0;pointer-events:none;transition:.35s;z-index:90}
  .overlay.show{opacity:1;pointer-events:auto}
  .drawer{position:fixed;top:0;right:0;height:100%;width:min(430px,100%);z-index:100;display:flex;flex-direction:column; background:rgba(18,22,29,.96);backdrop-filter:blur(24px);border-left:1px solid var(--border);transform:translateX(105%);transition:.5s cubic-bezier(.16,1,.3,1)}
  .drawer.open{transform:translateX(0)}
  .drawer-head{display:flex;justify-content:space-between;align-items:center;padding:20px 22px;padding-top:calc(20px + var(--safe-top));border-bottom:1px solid var(--border)}
  .drawer-head h2{margin:0;font-size:1.15rem;font-weight:900}
  .x{background:var(--glass);border:1px solid var(--border);color:var(--muted);width:34px;height:34px;border-radius:50%;font-size:.95rem;transition:.2s}
  .x:hover{color:var(--text);border-color:var(--border-glow)}
  .checkout-steps { display: flex; align-items: center; justify-content: center; padding: 16px 20px; background: rgba(10,13,18,.5); border-bottom: 1px solid var(--border); }
  .step { display: flex; flex-direction: column; align-items: center; gap: 6px; opacity: .4; transition: .3s; }
  .step.active { opacity: 1; }
  .step.completed .step-num { background: var(--primary); color: #071018; border-color: var(--primary); }
  .step-num { width: 28px; height: 28px; border-radius: 50%; background: var(--glass); border: 2px solid var(--border); display: grid; place-items: center; font-weight: 800; font-size: .8rem; transition: .3s; }
  .step.active .step-num { border-color: var(--border-glow); box-shadow: 0 0 12px rgba(0,230,118,.3); animation: pulseGlow 1.5s ease infinite; }
  .step span { font-size: .7rem; font-weight: 700; color: var(--muted); }
  .step.active span { color: var(--text); }
  .step-line { width: 30px; height: 2px; background: var(--border); margin: 0 6px; }
  @keyframes pulseGlow{0%,100%{box-shadow:0 0 8px rgba(0,230,118,0.3)}50%{box-shadow:0 0 20px rgba(0,230,118,0.6)}}
  .drawer-body{flex:1;overflow-y:auto;padding:18px 22px}
  .checkout-panel { display: none; animation: fadeIn .4s ease; }
  .checkout-panel.active { display: block; }
  .footer-panel { display: none; }
  .footer-panel.active { display: block; }
  .c-item{display:flex;align-items:center;gap:12px;padding:12px 0;border-bottom:1px solid var(--border);animation:slideIn .35s ease backwards}
  @keyframes slideIn{from{opacity:0;transform:translateX(-14px)}to{opacity:1;transform:none}}
  .c-thumb{width:48px;height:48px;border-radius:12px;display:grid;place-items:center;font-size:1.3rem;flex-shrink:0;overflow:hidden;background:linear-gradient(160deg,#122036,#0a1220)}
  .c-info{flex:1;min-width:0}
  .c-info b{display:block;font-size:.88rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .c-info span{color:var(--primary);font-weight:800;font-size:.8rem}
  .c-rm{background:transparent;border:none;color:var(--muted);font-size:.73rem;font-weight:700;text-decoration:underline}
  .c-rm:hover{color:var(--danger)}
  .empty-cart-cta { text-align: center; padding: 40px 20px; }
  .empty-cart-cta .icon { font-size: 3rem; margin-bottom: 12px; opacity: .5; }
  .empty-cart-cta p { color: var(--muted); margin: 0 0 16px; }
  .payment-summary { background: var(--glass); border: 1px solid var(--border); border-radius: 16px; padding: 18px; margin-bottom: 20px; }
  .payment-summary h3 { margin: 0 0 14px; font-size: 1rem; font-weight: 800; }
  .summary-items { max-height: 150px; overflow-y: auto; margin-bottom: 14px; padding-right: 4px; }
  .summary-item { display: flex; justify-content: space-between; padding: 8px 0; border-bottom: 1px solid var(--border); font-size: .88rem; }
  .summary-item:last-child { border-bottom: none; }
  .summary-total { display: flex; justify-content: space-between; align-items: center; padding-top: 14px; border-top: 2px solid var(--border); font-weight: 800; }
  .summary-total .amount { color: var(--primary); font-size: 1.2rem; font-weight: 900; }
  .qr-container { background: #fff; border-radius: 16px; padding: 16px; display: flex; gap: 16px; align-items: center; margin-bottom: 16px; }
  .qr-code { width: 120px; height: 120px; object-fit: contain; flex-shrink: 0; }
  .qr-info { flex: 1; }
  .qr-amount { margin: 0 0 6px; font-size: .9rem; color: #1a1a1a; }
  .qr-amount b { color: #00b359; font-size: 1.2rem; font-weight: 900; }
  .qr-hint { margin: 0; font-size: .75rem; color: #666; }
  .upload-area { border: 2px dashed rgba(255,255,255,.2); border-radius: 16px; padding: 24px 16px; text-align: center; transition: .3s; background: var(--glass); cursor: pointer; }
  .upload-area:hover, .upload-area.dragover { border-color: var(--border-glow); background: var(--primary-dim); }
  .upload-icon { font-size: 2rem; margin-bottom: 8px; }
  .upload-area p { margin: 0 0 4px; font-weight: 700; font-size: .9rem; }
  .upload-hint { color: var(--muted); font-size: .75rem; }
  .slip-preview { position: relative; margin-top: 12px; border-radius: 12px; overflow: hidden; border: 2px solid var(--border-glow); }
  .slip-preview img { width: 100%; max-height: 180px; object-fit: cover; display: block; }
  .remove-slip { position: absolute; top: 6px; right: 6px; width: 28px; height: 28px; border-radius: 50%; background: rgba(0,0,0,.7); border: 1px solid var(--danger); color: var(--danger); font-size: .8rem; display: grid; place-items: center; transition: .2s; }
  .remove-slip:hover { background: var(--danger); color: #fff; }
  .success-animation { text-align: center; padding: 30px 10px; }
  .check-circle { width: 70px; height: 70px; margin: 0 auto 20px; animation: scaleIn .5s cubic-bezier(.16,1,.3,1); }
  .check-circle svg { width: 100%; height: 100%; }
  .check-circle polyline { stroke-dasharray: 50; stroke-dashoffset: 50; animation: drawCheck .6s .3s forwards; }
  @keyframes scaleIn { from { transform: scale(0); } to { transform: scale(1); } }
  @keyframes drawCheck { to { stroke-dashoffset: 0; } }
  .success-animation h3 { margin: 0 0 10px; font-size: 1.3rem; font-weight: 900; }
  .success-animation p { color: var(--muted); font-size: .9rem; line-height: 1.5; margin: 0; }
  .success-actions { padding: 0 10px 10px; }
  .drawer-foot{padding:18px 22px;padding-bottom:calc(18px + var(--safe-bottom));border-top:1px solid var(--border)}
  .total-row{display:flex;justify-content:space-between;margin-bottom:14px;font-weight:700;color:var(--muted)}
  .total-row .amt{font-size:1.3rem;font-weight:900;color:var(--primary)}
  .w100{width:100%}
  .status-box{margin-top:12px;padding:13px;border-radius:12px;font-weight:700;text-align:center;font-size:.85rem;animation:fadeIn .3s ease}
  .status-box.pending{color:var(--gold);background:var(--gold-dim);border:1px solid rgba(251,191,36,.25)}
  .status-box.success{color:var(--primary);background:var(--primary-dim);border:1px solid rgba(0,230,118,.3)}
  .status-box.error{color:var(--danger);background:var(--danger-dim);border:1px solid rgba(255,92,92,.3)}
  @keyframes fadeIn{from{opacity:0}to{opacity:1}}
  .modal{display:none;position:fixed;inset:0;background:rgba(0,0,0,.65);backdrop-filter:blur(10px);z-index:200; justify-content:center;align-items:center;padding:18px;opacity:0;transition:.3s}
  .modal.active{display:flex;opacity:1}
  .modal-box{background:rgba(18,22,29,.94);backdrop-filter:blur(24px);border:1px solid var(--border);border-radius:var(--r); width:100%;max-width:500px;max-height:90vh;overflow-y:auto;padding:26px;position:relative; transform:translateY(20px) scale(.96);transition:.4s cubic-bezier(.16,1,.3,1)}
  .modal.active .modal-box{transform:none}
  .modal-box::before{content:'';position:absolute;top:0;left:0;right:0;height:3px;background:linear-gradient(90deg,var(--primary),var(--accent),var(--pink));z-index:6}
  .modal-box h2{margin:0 0 20px;font-size:1.25rem;font-weight:900}
  .modal-close{position:absolute;top:16px;right:16px;z-index:5}
  .form-group{margin-bottom:15px}
  label{display:block;font-size:.7rem;color:var(--muted);text-transform:uppercase;letter-spacing:.08em;font-weight:800;margin-bottom:6px}
  input,textarea,select{width:100%;padding:12px 14px;background:var(--glass);border:1px solid var(--border);color:var(--text); border-radius:12px;font-family:inherit;font-size:.92rem;transition:.25s;outline:none}
  input:focus,textarea:focus,select:focus{border-color:var(--primary);box-shadow:0 0 0 3px var(--primary-dim)}
  input::placeholder,textarea::placeholder{color:#4b5568}
  select option{background:#0c0f15}
  .hint{font-size:.72rem;color:var(--muted);margin-top:5px}
  .file-error{color:var(--danger);font-size:.78rem;margin-top:6px;display:none;font-weight:600}
  .file-zone{border:1.5px dashed rgba(255,255,255,.22);border-radius:14px;padding:16px;text-align:center;cursor:pointer;transition:.3s}
  .file-zone.drag{border-color:var(--primary);background:var(--primary-dim)}
  .file-zone p{margin:0;font-size:.8rem;color:var(--muted);font-weight:600}
  .file-zone img.prev{display:none;max-width:100%;max-height:110px;border-radius:10px;margin-top:8px;border:1px solid var(--border)}
  .auth-toggle{text-align:center;cursor:pointer;color:var(--accent);margin-top:16px;font-weight:700;font-size:.88rem}
  .toasts{position:fixed;top:calc(76px + var(--safe-top));right:16px;left:16px;z-index:300;display:flex;flex-direction:column;gap:8px;pointer-events:none;align-items:flex-end}
  .toast{background:rgba(18,22,29,.95);border:1px solid var(--border);border-left:3px solid var(--primary);padding:12px 18px;border-radius:12px;font-size:.85rem;font-weight:600;box-shadow:0 10px 30px rgba(0,0,0,.5);animation:tIn .4s cubic-bezier(.16,1,.3,1);max-width:360px}
  .toast.error{border-left-color:var(--danger)}.toast.warn{border-left-color:var(--gold)}
  @keyframes tIn{from{opacity:0;transform:translateX(30px)}to{opacity:1;transform:none}}
  .skeleton{background:linear-gradient(110deg,#101623 8%,#1a2334 18%,#101623 33%);background-size:200% 100%;animation:shimmer 1.5s infinite;border-radius:var(--r);height:120px}
  @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
  .empty-state{grid-column:1/-1;text-align:center;padding:60px 20px;color:var(--muted)}
  .empty-state .icon{font-size:3rem;margin-bottom:14px;opacity:.5}
  .empty-state h3{color:var(--text);margin:0 0 8px;font-weight:800}
  .empty-state p{font-size:.88rem;margin:0 0 18px}
  .thumb,.c-thumb,.m-avatar{position:relative}
  .thumb img,.c-thumb img,.m-avatar img{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;object-position:center; opacity:0;transition:opacity .45s ease,transform .6s cubic-bezier(.16,1,.3,1)}
  .thumb::before{content:'';position:absolute;inset:0;background:linear-gradient(110deg,#101623 8%,#1a2334 18%,#101623 33%);background-size:200% 100%;animation:shimmer 1.4s infinite}
  .thumb.img-loaded::before{animation:none;opacity:0;transition:opacity .4s}
  .thumb img.loaded,.c-thumb img.loaded,.m-avatar img.loaded{opacity:1}
  .card:hover .thumb img.loaded{transform:scale(1.08)}
  .products-pager{display:flex;flex-direction:column;align-items:center;gap:10px;padding:22px 0 8px;min-height:48px;color:var(--muted);font-size:.8rem}
  .products-pager button[hidden]{display:none!important}
  .products-pager .btn{min-width:150px}
  .products-pager.is-loading{opacity:.7;pointer-events:none}
  #productsGrid .card{will-change:auto}
  #productsGrid .card::before{animation:none}
  #productsGrid .card:hover{transform:translateY(-3px)}
  @media (prefers-reduced-motion:reduce){
    .products-pager,.products-pager *{transition:none!important;animation:none!important}
  }

  @media(max-width:820px){
    nav{display:none}.auth-btn{display:none}.caret{display:inline-block}
    header{height:calc(56px + var(--safe-top));padding:0 14px;padding-top:var(--safe-top);gap:8px}
    .logo{font-size:.68rem;padding:4px 6px;gap:9px}
    .logo-tile{width:34px;height:34px;font-size:1rem}
    .cart-btn{padding:10px 14px}input,textarea,select{font-size:16px}
    .toasts{left:12px;right:12px}
    .gallery{aspect-ratio:16/10}
    .modal{padding:0;align-items:flex-end}
    .detail-modal .modal-box{
      max-height:92dvh;
      height:auto;
      border-radius:20px 20px 0 0;
      padding-top:calc(env(safe-area-inset-top) + 8px);
      transform:translateY(100%);
      transition:transform .4s cubic-bezier(.16,1,.3,1);
    }
    .detail-modal.active .modal-box{
      transform:translateY(0);
      animation: slideUpDetail .4s cubic-bezier(.16,1,.3,1) both;
    }
    .detail-modal.closing .modal-box{
      animation: none;
      transform: translateY(100%);
      transition: transform .4s cubic-bezier(.16,1,.3,1);
    }
    .detail-modal .modal-close{
      top:calc(env(safe-area-inset-top) + 8px);
      right:16px;
    }
    .thumb { width: 100px; }
    .card { min-height: 100px; }
    .card-body { padding: 12px; }
    .title-row h3 { font-size: .95rem; }
    .hero-title{font-size:1.5rem}
    .hero-subtitle{font-size:1rem}
    .intro-section{padding:60px 20px}
    .section-title h2{font-size:1.6rem}
    .feature-card{padding:24px}
    .step-card{padding:30px 20px}
    .qr-container { flex-direction: column; text-align: center; }
    .qr-code { width: 160px; height: 160px; }
  }
  @media(prefers-reduced-motion:reduce){*,*::before,*::after{animation-duration:.01ms!important;transition-duration:.01ms!important}}
  
  @keyframes gradientShift {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  @keyframes rainbowGlow {
    0% { background-position: 0% 50%; }
    50% { background-position: 100% 50%; }
    100% { background-position: 0% 50%; }
  }
  @keyframes slideUpDetail {
    from { transform: translateY(100%); }
    to { transform: translateY(0); }
  }

  /* === MC STORE 2.0: lighter visual system + performance overrides === */
  :root{--r:18px;--surface:#111722;--surface-2:#151d2a;--border:rgba(255,255,255,.075)}
  html{scroll-behavior:auto}
  body{background-image:radial-gradient(700px 420px at 8% -10%,rgba(0,230,118,.07),transparent 65%),radial-gradient(650px 400px at 92% 0%,rgba(167,139,250,.06),transparent 65%);background-size:auto;animation:none}
  header{background:rgba(10,14,20,.94);backdrop-filter:none;-webkit-backdrop-filter:none;box-shadow:0 8px 28px rgba(0,0,0,.16)}
  .logo-tile{animation:none;box-shadow:0 0 14px rgba(0,230,118,.18)}
  .dropdown,.drawer,.modal-box{backdrop-filter:none;-webkit-backdrop-filter:none;background:#121821}
  .overlay,.modal{backdrop-filter:none;-webkit-backdrop-filter:none}
  .landing-orb,.hero-orb{animation:none;filter:blur(70px);opacity:.22}
  .hero-icon{animation:none}
  .card{background:linear-gradient(180deg,rgba(255,255,255,.055),rgba(255,255,255,.025));backdrop-filter:none;-webkit-backdrop-filter:none;min-height:0;display:flex;flex-direction:column;transition:transform .18s ease,border-color .18s ease,box-shadow .18s ease}
  .card::before{display:none}
  .card:hover{transform:translateY(-3px);box-shadow:0 12px 28px rgba(0,0,0,.28),0 0 18px rgba(34,211,238,.08)}
  .grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:16px}
  .thumb{width:100%;height:auto;aspect-ratio:16/9;border-radius:var(--r) var(--r) 0 0;background:#0e1622}
  .card-body{padding:14px 15px 15px;gap:8px}
  .title-row h3{font-size:.98rem}
  .creator{font-size:.78rem;-webkit-line-clamp:2}
  .card-foot{padding-top:8px;flex-wrap:nowrap}
  .card-foot .btn{margin-left:auto}
  .toolbar{top:calc(64px + var(--safe-top));background:rgba(10,14,20,.96);backdrop-filter:none;-webkit-backdrop-filter:none;border:1px solid var(--border)}
  .stat,.feature-card,.step-card,.profile-card,.manage{backdrop-filter:none;-webkit-backdrop-filter:none}
  .thumb::before{animation:none;background:#101623}
  .thumb img,.c-thumb img,.m-avatar img{transition:opacity .2s ease}
  .btn,.chip,.auth-btn,.cart-btn{transition:transform .16s ease,border-color .16s ease,background-color .16s ease,box-shadow .16s ease}
  .btn-primary{box-shadow:0 4px 14px rgba(0,230,118,.18)}
  .btn-primary::after{display:none}
  .skeleton{animation:none;background:#151d2a}
  .reveal{opacity:1;transform:none}
  .reveal.visible{animation:none}
  @media(max-width:820px){
    .grid{grid-template-columns:1fr 1fr;gap:12px}
    .card:hover{transform:none;box-shadow:none}
    .thumb{aspect-ratio:16/10}
    .toolbar{top:calc(56px + var(--safe-top));padding:8px 4px}
  }
  @media(max-width:560px){
    .grid{grid-template-columns:1fr}
    .card{display:grid;grid-template-columns:108px 1fr}
    .thumb{height:100%;aspect-ratio:auto;border-radius:var(--r) 0 0 var(--r)}
    .card-body{min-width:0}
  }
  @media(prefers-reduced-motion:reduce){html{scroll-behavior:auto}}

/* =========================================================
   PHASE 2 — MARKETPLACE UI SYSTEM
   ========================================================= */
.marketplace-shell{max-width:1240px;margin:0 auto;padding:0 20px 80px}
.marketplace-head{display:flex;align-items:end;justify-content:space-between;gap:20px;margin:24px 0 18px}
.marketplace-head h2{margin:0;font-size:clamp(1.45rem,3vw,2rem);letter-spacing:-.03em}
.marketplace-head p{margin:6px 0 0;color:var(--muted);font-size:.9rem}
.marketplace-count{display:none !important}
#productsGrid.grid{grid-template-columns:repeat(4,minmax(0,1fr));gap:18px}
#productsGrid .card{display:flex;flex-direction:column;min-height:0;height:100%;max-width:none;border-radius:18px;background:linear-gradient(180deg,rgba(18,27,39,.96),rgba(10,16,24,.96));border-color:rgba(255,255,255,.075);box-shadow:0 8px 30px rgba(0,0,0,.18);backdrop-filter:none;-webkit-backdrop-filter:none;transition:transform .2s ease,border-color .2s ease,box-shadow .2s ease}
#productsGrid .card:hover{transform:translateY(-4px);border-color:rgba(34,211,238,.45);box-shadow:0 16px 36px rgba(0,0,0,.32)}
#productsGrid .thumb{width:100%;height:auto;aspect-ratio:16/9;border-radius:17px 17px 0 0;background:#0b1420}
#productsGrid .thumb img{width:100%;height:100%;display:block;object-fit:cover;transition:transform .35s ease}
#productsGrid .card:hover .thumb img{transform:scale(1.035)}
#productsGrid .card-body{padding:15px;gap:12px}
#productsGrid .title-row{align-items:flex-start}
#productsGrid .title-row h3{font-size:.98rem;line-height:1.4}
#productsGrid .creator{-webkit-line-clamp:2;min-height:2.25em}
#productsGrid .card-foot{display:flex;justify-content:space-between;align-items:center;padding-top:10px;gap:8px;flex-wrap:nowrap}
#productsGrid .price{font-size:1rem}
#productsGrid .add-btn{min-height:36px;padding:8px 14px;font-size:.78rem;white-space:nowrap;flex-shrink:0}
.product-card-open{position:absolute;inset:0;z-index:1;background:transparent;border:0;cursor:pointer}
#productsGrid .add-btn{position:relative;z-index:3}
.product-skeleton{overflow:hidden;border-radius:18px;border:1px solid rgba(255,255,255,.06);background:#101923}
.product-skeleton .sk-media{aspect-ratio:16/9;background:linear-gradient(90deg,#101923 25%,#172332 37%,#101923 63%);background-size:400% 100%;animation:skeletonShimmer 1.25s infinite}
.product-skeleton .sk-body{padding:15px}.product-skeleton .sk-line{height:11px;border-radius:6px;margin:9px 0;background:linear-gradient(90deg,#121d29 25%,#1b2938 37%,#121d29 63%);background-size:400% 100%;animation:skeletonShimmer 1.25s infinite}.product-skeleton .sk-line.short{width:55%}.product-skeleton .sk-line.button{width:42%;height:34px;margin-top:16px}
@keyframes skeletonShimmer{0%{background-position:100% 0}100%{background-position:-100% 0}}
.detail-modal-layout{display:grid;grid-template-columns:minmax(0,1.05fr) minmax(300px,.95fr);gap:28px;align-items:start}
.detail-panel{min-width:0}
.detail-panel .detail-body{padding-top:4px}
.detail-kicker{display:flex;gap:8px;align-items:center;flex-wrap:wrap;color:var(--muted);font-size:.78rem;margin-bottom:10px}
.detail-title{font-size:clamp(1.5rem,4vw,2.2rem);line-height:1.15;margin:0 0 12px;letter-spacing:-.035em}
.detail-lead{color:var(--muted);line-height:1.75;margin:0 0 18px}
.detail-specs{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:20px 0}
.detail-spec{padding:12px 14px;border:1px solid var(--border);border-radius:13px;background:rgba(255,255,255,.025)}
.detail-spec small{display:block;color:var(--muted);font-size:.7rem;margin-bottom:4px}.detail-spec strong{font-size:.88rem}
.detail-actions{display:flex;gap:10px;flex-wrap:wrap;margin:18px 0 24px}.detail-actions .btn{min-height:42px}
@media (max-width:1050px){#productsGrid.grid{grid-template-columns:repeat(3,minmax(0,1fr))}}
@media (max-width:760px){
  .marketplace-shell{padding:0 14px 60px}
  .marketplace-head{align-items:flex-start;flex-direction:column;margin-top:18px;gap:6px}
  #productsGrid.grid{grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}
  #productsGrid .card{border-radius:15px}
  #productsGrid .thumb{border-radius:14px 14px 0 0}
  #productsGrid .card-body{padding:12px}
  #productsGrid .title-row h3{font-size:.88rem}
  #productsGrid .creator{font-size:.74rem}
  #productsGrid .card-foot{align-items:flex-start;flex-direction:column}
  #productsGrid .add-btn{width:100%}
  .detail-modal-layout{grid-template-columns:1fr;gap:18px}
  .detail-specs{grid-template-columns:1fr 1fr}
}
@media (max-width:420px){#productsGrid.grid{grid-template-columns:1fr}.detail-specs{grid-template-columns:1fr}}
@media (prefers-reduced-motion:reduce){#productsGrid .thumb img,.product-skeleton .sk-media,.product-skeleton .sk-line{animation:none;transition:none}}


  /* Phase 3: discovery surfaces */
  .discovery-strip{display:grid;grid-template-columns:1fr;gap:18px;margin:0 0 22px}
  .discovery-panel{border:1px solid var(--border);background:rgba(16,22,20,.72);border-radius:18px;padding:18px}
  .discovery-panel[hidden]{display:none}
  .discovery-head{display:flex;align-items:center;justify-content:space-between;gap:12px;margin-bottom:12px}
  .discovery-head h3{margin:0;font-size:1rem}
  .discovery-head span{color:var(--muted);font-size:.78rem}
  .discovery-grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
  .mini-product{position:relative;display:grid;grid-template-columns:54px 1fr;gap:10px;align-items:center;padding:10px;border:1px solid var(--border);border-radius:13px;background:rgba(255,255,255,.025);cursor:pointer;min-width:0}
  .mini-product:hover{border-color:var(--border-glow);transform:translateY(-1px)}
  .mini-product img,.mini-product .mini-fallback{width:54px;height:54px;border-radius:10px;object-fit:cover;background:rgba(255,255,255,.04);display:grid;place-items:center}
  .mini-product b{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-size:.84rem}
  .mini-product small{display:block;color:var(--muted);margin-top:3px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
  .fav-btn{position:absolute;right:10px;top:10px;width:30px;height:30px;border-radius:50%;border:1px solid var(--border);background:rgba(8,12,10,.78);color:#fff;cursor:pointer;display:grid;place-items:center;z-index:2}
  .fav-btn:hover{border-color:var(--border-glow);background:rgba(0,230,118,.12)}
  .fav-btn.is-fav{color:#ff6b9a;border-color:rgba(255,107,154,.35)}
  .card{position:relative}
  .card .fav-btn{opacity:.82}
  .card:hover .fav-btn,.card .fav-btn:focus-visible{opacity:1}
  .detail-discovery{margin-top:24px;padding-top:20px;border-top:1px solid var(--border)}
  .detail-discovery h3{font-size:.95rem;margin:0 0 12px}
  .related-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:10px}
  @media(max-width:900px){.discovery-grid{grid-template-columns:repeat(2,minmax(0,1fr))}}
  @media(max-width:560px){.discovery-grid,.related-grid{grid-template-columns:1fr}.discovery-panel{padding:14px}}


  .wallet-pill{display:none;align-items:center;gap:7px;padding:9px 12px;border:1px solid var(--border);border-radius:12px;background:var(--glass);font-size:.82rem;font-weight:800;cursor:pointer}.wallet-pill.logged{display:flex}.wallet-pill b{color:var(--primary)}
  .pay-options{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:10px;margin:12px 0 18px}.pay-option{border:1px solid var(--border);background:var(--glass);border-radius:14px;padding:14px;text-align:left;cursor:pointer}.pay-option.active{border-color:var(--border-glow);box-shadow:0 0 18px rgba(0,230,118,.10)}.pay-option small{display:block;color:var(--muted);margin-top:4px}.wallet-balance-box{padding:14px;border:1px solid var(--border);border-radius:14px;background:rgba(0,230,118,.05);margin-bottom:14px}.wallet-balance-box strong{font-size:1.35rem}.wallet-modal-grid{display:grid;grid-template-columns:1fr 1fr;gap:16px}.wallet-qr{display:grid;place-items:center;padding:14px;border:1px solid var(--border);border-radius:14px;background:#fff}.wallet-qr img{width:min(220px,100%);height:auto}.wallet-topup-amount{font-size:1.15rem;font-weight:900;margin:8px 0}.wallet-topup-note{font-size:.78rem;color:var(--muted);line-height:1.5;margin-top:8px}.wallet-transactions{max-height:260px;overflow:auto}.wallet-tx{display:flex;justify-content:space-between;gap:10px;padding:10px 0;border-bottom:1px solid var(--border);font-size:.82rem}.wallet-tx .credit{color:var(--primary)}.wallet-tx .debit{color:#ff8a80}@media(max-width:650px){.pay-options,.wallet-modal-grid{grid-template-columns:1fr}}
</style>
</head>
<body>

<header>
  <div class="menu-wrap">
    <button class="logo" id="logoBtn" onclick="toggleMenu(event)" aria-label="Open menu"><div class="logo-tile">⛏️</div>MC STORE<span class="caret">▼</span></button>
    <div class="dropdown" id="logoMenu">
      <button onclick="switchView('store');closeMenu()" data-i18n="menu_explore"><span>🧭</span> สำรวจ</button>
      <button id="mDashboard" style="display:none" onclick="switchView('dashboard');closeMenu()" data-i18n="menu_studio"><span>🛠️</span> สตูดิโอผู้สร้าง</button>
      <button id="mProfile" style="display:none" onclick="switchView('profile');closeMenu()" data-i18n="menu_library"><span>📚</span> คลังของฉัน</button>
      <button id="mAccount" style="display:none" onclick="switchView('account');closeMenu()" data-i18n="menu_profile"><span>👤</span> โปรไฟล์</button>
      <div class="dd-divider" id="mDivider" style="display:none"></div>
      <button id="mAuth" onclick="openAuthModal();closeMenu()" data-i18n="menu_login"><span>🔑</span> เข้าสู่ระบบ / สมัครสมาชิก</button>
    </div>
  </div>
  <nav>
    <button data-view="store" class="active" onclick="switchView('store',this)" data-i18n="nav_explore">สำรวจ</button>
    <button data-view="dashboard" id="navDashboard" style="display:none" onclick="switchView('dashboard',this)" data-i18n="nav_studio">สตูดิโอ</button>
    <button data-view="profile" id="navProfile" style="display:none" onclick="switchView('profile',this)" data-i18n="nav_library">คลัง</button>
    <button data-view="account" id="navAccount" style="display:none" onclick="switchView('account',this)" data-i18n="nav_profile">โปรไฟล์</button>
  </nav>
  <div class="header-right">
    <button class="auth-btn" id="langToggle" onclick="toggleLanguage()" style="margin-right: 4px;" aria-label="Toggle language">🇬🇧 EN</button>
    <button class="auth-btn" id="authBtn" onclick="openAuthModal()" data-i18n="btn_login">เข้าสู่ระบบ</button>
    <button class="wallet-pill" id="walletPill" onclick="openWalletModal()" aria-label="Wallet">💳 <span>Wallet</span> ฿<b id="walletBalance">0.00</b></button>
    <button class="cart-btn" onclick="openCart()" aria-label="Open cart">🛒 <span data-i18n="cart_btn">ตะกร้า</span><span class="cart-count" id="cartCount">0</span></button>
  </div>
</header>

<main>
  <!-- INTRO PAGE -->
  <section id="introView" class="view active">
    <button class="hide-intro" onclick="showStore()" data-i18n="btn_skip">ข้าม →</button>
    
    <div class="intro-hero">
      <div class="hero-orb hero-orb-1"></div>
      <div class="hero-orb hero-orb-2"></div>
      <div class="hero-orb hero-orb-3"></div>
      <div class="hero-orb hero-orb-4"></div>
      
      <div class="hero-icon fade-up d1">⛏️</div>
      <h1 class="hero-title fade-up d2">MC STORE</h1>
      <p class="hero-subtitle fade-up d3" data-i18n="hero_subtitle">ตลาดกลางแอดออน Minecraft ที่ใหญ่ที่สุดในไทย<br>ดาวน์โหลดง่าย ปลอดภัย จ่ายผ่าน PromptPay</p>
      
      <div class="hero-cta fade-up d4">
        <button class="btn-hero btn-hero-primary" onclick="showStore()">
          <span>🧭</span> <span data-i18n="hero_cta_explore">เริ่มสำรวจร้านค้า</span>
        </button>
        <button class="btn-hero btn-hero-secondary" onclick="scrollToSection('features')">
          <span>ℹ️</span> <span data-i18n="hero_cta_learn">เรียนรู้เพิ่มเติม</span>
        </button>
      </div>
      
      <div class="hero-scroll">
        <span data-i18n="hero_scroll">เลื่อนลงเพื่อดูเพิ่มเติม</span>
        <span style="font-size:1.5rem">↓</span>
      </div>
    </div>
    
    <div class="intro-section" id="features">
      <div class="section-title reveal">
        <h2 data-i18n="feat_title">ทำไมต้อง MC Store?</h2>
        <p data-i18n="feat_subtitle">แพลตฟอร์มที่ออกแบบมาเพื่อชุมชน Minecraft โดยเฉพาะ</p>
      </div>
      
      <div class="features-grid">
        <div class="feature-card reveal">
          <div class="feature-icon">✅</div>
          <h3 data-i18n="feat_1_title">ผู้สร้างยืนยันตัวตน</h3>
          <p data-i18n="feat_1_desc">ทุกแอดออนมาจากผู้สร้างที่ผ่านการตรวจสอบ ไม่มีไวรัสหรือมัลแวร์แฝง ปลอดภัย 100%</p>
        </div>
        <div class="feature-card reveal" style="animation-delay:.1s">
          <div class="feature-icon">⚡</div>
          <h3 data-i18n="feat_2_title">ดาวน์โหลดทันที</h3>
          <p data-i18n="feat_2_desc">ชำระเงินเสร็จ รับไฟล์ทันที ไม่ต้องรอ ไม่ต้องกดรับของ ระบบอัตโนมัติ 24/7</p>
        </div>
        <div class="feature-card reveal" style="animation-delay:.2s">
          <div class="feature-icon">🔒</div>
          <h3 data-i18n="feat_3_title">ชำระเงินปลอดภัย</h3>
          <p data-i18n="feat_3_desc">รองรับ PromptPay ตรวจสอบสลิปอัตโนมัติ ไม่ต้องส่งเลขที่บัญชีให้วุ่นวาย</p>
        </div>
        <div class="feature-card reveal" style="animation-delay:.3s">
          <div class="feature-icon">🎁</div>
          <h3 data-i18n="feat_4_title">มีแอดออนฟรี</h3>
          <p data-i18n="feat_4_desc">มีแอดออนคุณภาพให้ดาวน์โหลดฟรีมากมาย ไม่ต้องเสียเงินก็สนุกได้</p>
        </div>
        <div class="feature-card reveal" style="animation-delay:.4s">
          <div class="feature-icon">📚</div>
          <h3 data-i18n="feat_5_title">คลังส่วนตัว</h3>
          <p data-i18n="feat_5_desc">เข้าถึงแอดออนที่ซื้อแล้วได้ตลอดชีพ ดาวน์โหลดซ้ำได้ไม่จำกัด</p>
        </div>
        <div class="feature-card reveal" style="animation-delay:.5s">
          <div class="feature-icon">🛠️</div>
          <h3 data-i18n="feat_6_title">สำหรับผู้สร้าง</h3>
          <p data-i18n="feat_6_desc">ขายแอดออนของคุณเอง รับรายได้จริง ระบบจัดการง่าย มี Dashboard ครบครัน</p>
        </div>
      </div>
    </div>
    
    <div class="intro-section" style="background:linear-gradient(180deg,var(--glass),transparent)">
      <div class="section-title reveal">
        <h2 data-i18n="how_title">วิธีใช้งาน</h2>
        <p data-i18n="how_subtitle">เพียง 3 ขั้นตอน ก็เริ่มสนุกกับแอดออนใหม่ๆ ได้แล้ว</p>
      </div>
      <div class="steps-container">
        <div class="step-card reveal">
          <div class="step-number">1</div>
          <h3 data-i18n="how_1_title">ค้นหาแอดออน</h3>
          <p data-i18n="how_1_desc">เรียกดูแอดออนจากหมวดหมู่ต่างๆ หรือใช้ช่องค้นหาเพื่อหาสิ่งที่คุณต้องการ</p>
        </div>
        <div class="step-card reveal" style="animation-delay:.1s">
          <div class="step-number">2</div>
          <h3 data-i18n="how_2_title">ชำระเงิน</h3>
          <p data-i18n="how_2_desc">สแกน QR PromptPay โอนเงิน แล้วอัปโหลดสลิป ระบบจะตรวจสอบอัตโนมัติ</p>
        </div>
        <div class="step-card reveal" style="animation-delay:.2s">
          <div class="step-number">3</div>
          <h3 data-i18n="how_3_title">ดาวน์โหลด</h3>
          <p data-i18n="how_3_desc">รับไฟล์ทันทีหลังตรวจสอบเสร็จ นำไปใส่ใน Minecraft และเริ่มเล่น!</p>
        </div>
      </div>
    </div>
    
    <div class="stats-section">
      <div class="stats-grid">
        <div class="stat-card reveal"><div class="stat-value" data-target="500">0</div><div class="stat-label" data-i18n="stat_addons">แอดออน</div></div>
        <div class="stat-card reveal" style="animation-delay:.1s"><div class="stat-value" data-target="50">0</div><div class="stat-label" data-i18n="stat_creators">ผู้สร้าง</div></div>
        <div class="stat-card reveal" style="animation-delay:.2s"><div class="stat-value" data-target="10000">0</div><div class="stat-label" data-i18n="stat_downloads">ดาวน์โหลด</div></div>
        <div class="stat-card reveal" style="animation-delay:.3s"><div class="stat-value" data-target="1000">0</div><div class="stat-label" data-i18n="stat_users">ผู้ใช้</div></div>
      </div>
    </div>
    
    <div class="featured-preview">
      <div class="section-title reveal">
        <h2 data-i18n="feat_preview_title">แอดออนยอดนิยม</h2>
        <p data-i18n="feat_preview_subtitle">ตัวอย่างแอดออนที่น่าสนใจจากร้านค้าของเรา</p>
      </div>
      <div class="preview-grid" id="featuredPreview">
        <div class="skeleton" style="height:280px"></div>
        <div class="skeleton" style="height:280px"></div>
        <div class="skeleton" style="height:280px"></div>
      </div>
    </div>
    
    <div class="community-cta">
      <div class="cta-box reveal">
        <h2 data-i18n="cta_title">พร้อมเริ่มผจญภัยหรือยัง?</h2>
        <p data-i18n="cta_desc">เข้าร่วมชุมชน Minecraft ที่ใหญ่ที่สุดในไทย<br>ค้นหาแอดออนใหม่ๆ และอัปเกรดประสบการณ์การเล่นของคุณ</p>
        <button class="btn-hero btn-hero-primary" onclick="showStore()">
          <span>🧭</span> <span data-i18n="cta_btn">เข้าสู่ MC Store</span>
        </button>
      </div>
    </div>
  </section>

  <!-- STORE VIEW -->
  <section id="storeView" class="view">
    <section id="landing" class="landing">
      <div class="landing-orb orb1"></div><div class="landing-orb orb2"></div>
      <div class="landing-orb orb3"></div><div class="landing-orb orb4"></div>
    </section>
    <div class="store-content">
      <div id="exploreTop" class="toolbar reveal">
        <div class="search">
          <input id="searchInput" data-i18n-placeholder="search_placeholder" placeholder="ค้นหาแอดออน..." oninput="queueFilter()">
          <button class="search-clear" id="searchClear" onclick="clearSearch()" aria-label="Clear search">✕</button>
        </div>
        <select id="sortSelect" class="sort-select" onchange="setSort(this.value)">
          <option value="new" data-i18n="sort_new">ใหม่ล่าสุด</option>
          <option value="priceAsc" data-i18n="sort_price_asc">ราคา ↑</option>
          <option value="priceDesc" data-i18n="sort_price_desc">ราคา ↓</option>
        </select>
      </div>
      <div class="chips reveal" id="catChips" style="margin-bottom: 18px;"></div>
      <div class="discovery-strip" id="discoveryStrip">
        <section class="discovery-panel" id="favoritesPanel" hidden>
          <div class="discovery-head"><h3>❤️ <span data-i18n="favorites_title">รายการโปรด</span></h3><span data-i18n="favorites_subtitle">สินค้าที่คุณบันทึกไว้</span></div>
          <div class="discovery-grid" id="favoritesGrid"></div>
        </section>
        <section class="discovery-panel" id="recentPanel" hidden>
          <div class="discovery-head"><h3>🕘 <span data-i18n="recent_title">ดูล่าสุด</span></h3><span data-i18n="recent_subtitle">กลับไปดูสินค้าที่คุณสนใจ</span></div>
          <div class="discovery-grid" id="recentGrid"></div>
        </section>
      </div>
      <div class="marketplace-shell">
        <div class="marketplace-head">
          <div><h2 data-i18n="marketplace_title">Minecraft Addons</h2><p data-i18n="marketplace_subtitle">ค้นหาแอดออนและคอนเทนต์สำหรับโลกของคุณ</p></div>
          <span id="productsCount" class="marketplace-count" aria-live="polite"></span>
        </div>
        <div id="productsGrid" class="grid"><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div><div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div></div>
        <div id="productsPager" class="products-pager" aria-live="polite">
          <button id="loadMoreProducts" class="btn btn-ghost" type="button" onclick="loadMoreProducts()" hidden>โหลดเพิ่ม</button>
          <span id="productsPageStatus"></span>
        </div>
      </div>
    </div>
  </section>

  <section id="dashboardView" class="view">
    <div class="stats">
      <div class="stat reveal"><div class="label" data-i18n="dash_revenue">รายได้รวม</div><div class="num" id="statRevenue">฿0</div><div class="delta" data-i18n="dash_revenue_desc">รายได้สะสมทั้งหมด</div>
        <svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none"><polyline id="sparkRev" points="" fill="none" stroke="#00e676" stroke-width="3" stroke-linecap="round"/></svg></div>
      <div class="stat reveal" style="animation-delay:.1s"><div class="label" data-i18n="dash_downloads">ยอดดาวน์โหลด</div><div class="num" id="statDownloads">0</div><div class="delta purple" data-i18n="dash_downloads_desc">คำสั่งซื้อที่ตรวจสอบแล้ว</div>
        <svg class="spark" viewBox="0 0 100 40" preserveAspectRatio="none"><polyline id="sparkDl" points="" fill="none" stroke="#a78bfa" stroke-width="3" stroke-linecap="round"/></svg></div>
      <div class="stat reveal" style="animation-delay:.2s"><div class="label" data-i18n="dash_active">แอดออนที่ขายอยู่</div><div class="num" id="statActive">0</div><div class="delta" data-i18n="dash_active_desc">เปิดขายในร้าน</div></div>
    </div>

    <div class="analytics-grid">
      <section class="analytics-card reveal">
        <div class="analytics-head"><div><h3>📈 <span data-i18n="dash_weekly_sales">ยอดขาย 7 วันล่าสุด</span></h3><div class="analytics-sub" data-i18n="dash_weekly_sales_sub">ดูแนวโน้มคำสั่งซื้อรายวัน</div></div><span id="analyticsTotal" class="analytics-sub"></span></div>
        <div id="salesChart" class="chart" aria-label="7 day sales chart"></div>
      </section>
      <section class="analytics-card reveal">
        <div class="analytics-head"><div><h3>🏆 <span data-i18n="dash_top_products">สินค้าขายดี</span></h3><div class="analytics-sub" data-i18n="dash_top_products_sub">จัดอันดับจากยอดขายทั้งหมด</div></div></div>
        <div id="topProducts" class="top-products"></div>
      </section>
    </div>
    <div class="dropzone reveal" id="dz" onclick="document.getElementById('dzFile').click()">
      <span class="dz-icon">📦</span><h3 data-i18n="dz_title">ลาก&วางแอดออนของคุณที่นี่</h3><p data-i18n="dz_desc">.mcaddon • .mcpack • .mcworld • .zip — หรือคลิกเพื่อเลือกไฟล์</p>
      <input type="file" id="dzFile" hidden>
    </div>
    <div class="studio-head reveal"><h2 data-i18n="dash_my_addons">แอดออนของคุณ</h2><button class="btn btn-primary btn-sm" onclick="openProductModal()" data-i18n="btn_add_addon">+ เพิ่มแอดออน</button></div>
    <div class="manage" id="creatorList"></div>
  </section>

  <section id="profileView" class="view">
    <div class="studio-head reveal"><h2 data-i18n="lib_title">แอดออนที่ซื้อแล้ว</h2></div>
    <div id="libraryGrid" class="grid"></div>
  </section>

  <section id="accountView" class="view">
    <div class="studio-head reveal"><h2 data-i18n="profile_title">โปรไฟล์ของฉัน</h2></div>
    <div class="profile-card reveal" id="profileCard"></div>
    <div id="roleSection"></div>
  </section>
</main>

<div class="overlay" id="overlay" onclick="closeCart()"></div>

<!-- CART DRAWER -->
<aside class="drawer" id="drawer">
  <div class="drawer-head">
    <h2 data-i18n="cart_title">ตะกร้าของคุณ 🛒</h2>
    <button class="x" onclick="closeCart()" aria-label="Close cart">✕</button>
  </div>
  <div class="checkout-steps" id="checkoutSteps">
    <div class="step active" data-step="1"><div class="step-num">1</div><span data-i18n="step_items">สินค้า</span></div>
    <div class="step-line"></div>
    <div class="step" data-step="2"><div class="step-num">2</div><span data-i18n="step_payment">ชำระเงิน</span></div>
    <div class="step-line"></div>
    <div class="step" data-step="3"><div class="step-num">3</div><span data-i18n="step_done">เสร็จสิ้น</span></div>
  </div>

  <div class="drawer-body">
    <div class="checkout-panel active" id="panelItems">
      <div id="cartItems"></div>
      <div class="empty-cart-cta" id="emptyCartCta" style="display:none">
        <div class="icon">🛍️</div>
        <p data-i18n="cart_empty">ตะกร้าว่างเปล่า</p>
        <button class="btn btn-primary btn-sm" onclick="closeCart();switchView('store')" data-i18n="btn_shop_now">ไปช้อปปิ้ง →</button>
      </div>
    </div>

    <div class="checkout-panel" id="panelPayment">
      <div class="payment-summary">
        <h3 data-i18n="summary_title">สรุปคำสั่งซื้อ</h3>
        <div class="summary-items" id="summaryItems"></div>
        <div class="summary-total">
          <span data-i18n="summary_total">ยอดรวมทั้งหมด</span>
          <span class="amount">฿<span id="summaryTotal">0</span></span>
        </div>
      </div>
      <div class="payment-method">
        <h4 style="margin:0 0 12px;font-size:.95rem;font-weight:800" data-i18n="pay_method_title">💳 วิธีการชำระเงิน</h4>
        <div class="pay-options">
          <button type="button" class="pay-option active" id="payWalletOption" onclick="selectPaymentMethod('wallet')">💳 <b>MC Wallet</b><small id="walletPayHint">ใช้ยอดคงเหลือในกระเป๋า</small></button>
          <button type="button" class="pay-option" id="payPromptOption" onclick="selectPaymentMethod('promptpay')">📱 <b>PromptPay</b><small>โอนและอัปโหลดสลิป</small></button>
        </div>
        <div class="wallet-balance-box" id="walletCheckoutBox">ยอดคงเหลือ: <strong>฿<span id="checkoutWalletBalance">0.00</span></strong></div>
      </div>
      <div class="qr-section" id="promptPaySection" style="margin-top:20px;display:none">
        <div class="qr-container">
          <img src="/qrcode.jpg" alt="PromptPay QR" class="qr-code">
          <div class="qr-info">
            <p class="qr-amount" style="margin:0 0 6px;font-size:.9rem;color:#1a1a1a"><span data-i18n="qr_amount">ยอดที่ต้องโอน</span>: <b style="color:#00b359;font-size:1.2rem;font-weight:900">฿<span id="qrAmount">0</span></b></p>
            <p class="qr-hint" style="margin:0;font-size:.75rem;color:#666" data-i18n="qr_hint">⏱️ กรุณาโอนให้ตรงยอดภายใน 15 นาที</p>
          </div>
        </div>
        <div class="upload-slip">
          <label class="slip-upload-label" style="cursor:pointer;display:block">
            <input type="file" id="slipFile" accept="image/*" hidden onchange="handleSlipUpload(this)">
            <div class="upload-area" id="uploadArea">
              <div class="upload-icon">📤</div>
              <p data-i18n="slip_upload_title">อัปโหลดสลิปการโอนเงิน</p>
              <span class="upload-hint" data-i18n="slip_upload_hint">คลิกหรือลากไฟล์มาวางที่นี่</span>
            </div>
          </label>
          <div class="slip-preview" id="slipPreview" style="display:none">
            <img id="slipImg" alt="Slip preview">
            <button class="remove-slip" onclick="removeSlip()">✕ <span data-i18n="btn_remove">ลบ</span></button>
          </div>
        </div>
      </div>
    </div>

    <div class="checkout-panel" id="panelSuccess">
      <div class="success-animation">
        <div class="check-circle">
          <svg viewBox="0 0 52 52">
            <circle cx="26" cy="26" r="25" fill="none" stroke="#00e676" stroke-width="2"/>
            <polyline points="16,26 22,32 36,18" fill="none" stroke="#00e676" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/>
          </svg>
        </div>
        <h3 data-i18n="success_title">ชำระเงินสำเร็จ! 🎉</h3>
        <p data-i18n="success_desc">ระบบกำลังตรวจสอบสลิปการโอน<br>แอดออนจะปรากฏในคลังของคุณทันที</p>
      </div>
      <div class="success-actions">
        <button class="btn btn-primary w100" onclick="closeCart();switchView('profile')" data-i18n="btn_go_library">📚 ไปที่คลังของฉัน</button>
        <button class="btn btn-ghost w100" onclick="closeCart();switchView('store')" style="margin-top:10px" data-i18n="btn_shop_more">🛍️ ซื้อเพิ่ม</button>
      </div>
    </div>
  </div>

  <div class="drawer-foot">
    <div class="footer-panel active" id="footerItems">
      <div class="total-row">
        <span><span data-i18n="total_items">ยอดรวม</span> (<span id="itemCount">0</span> <span data-i18n="total_items_unit">รายการ</span>)</span>
        <span class="amt">฿<span id="cartTotal">0</span></span>
      </div>
      <button class="btn btn-primary w100" id="proceedBtn" onclick="goToPayment()" data-i18n="btn_proceed">ดำเนินการชำระเงิน →</button>
    </div>
    <div class="footer-panel" id="footerPayment">
      <button class="btn btn-ghost w100" onclick="backToItems()" style="margin-bottom:10px" data-i18n="btn_back">← กลับไปแก้ไข</button>
      <form id="cartForm">
        <button type="submit" class="btn btn-primary w100" id="verifyBtn" disabled data-i18n="btn_confirm_pay">ยืนยันการชำระเงิน ✓</button>
      </form>
      <div id="walletPayStatus" class="status-box" style="display:none;margin-top:10px"></div>
      <div id="cartStatus"></div>
    </div>
    <div class="footer-panel" id="footerSuccess">
      <p style="text-align:center;color:var(--muted);font-size:.85rem;margin:0" data-i18n="footer_thanks">ขอบคุณที่ใช้บริการ MC Store ❤️</p>
    </div>
  </div>
</aside>

<!-- WALLET MODAL -->
<div class="modal" id="walletModal">
  <div class="modal-box" style="max-width:760px">
    <div class="modal-head"><h2>💳 MC Wallet</h2><button class="x" onclick="closeModal('walletModal')">✕</button></div>
    <div class="modal-body">
      <div class="wallet-modal-grid">
        <section>
          <div class="wallet-balance-box"><div style="color:var(--muted);font-size:.82rem">ยอดคงเหลือ</div><strong>฿<span id="walletModalBalance">0.00</span></strong></div>
          <h3 style="margin:0 0 10px">เติมเงิน</h3>
          <input class="input" id="walletTopupAmount" type="number" min="1" step="0.01" placeholder="จำนวนเงิน เช่น 100">
          <button class="btn btn-primary w100" style="margin-top:10px" onclick="startWalletTopup()">เติมเงินด้วย PromptPay</button>
          <div id="walletTopupArea" style="display:none;margin-top:14px">
            <div class="wallet-qr"><img src="/qrcode.jpg" alt="PromptPay QR"></div>
            <div class="wallet-topup-amount">ยอดที่ต้องโอน: ฿<span id="walletQrAmount">0.00</span></div>
            <p class="wallet-topup-note">สแกน QR แล้วโอนให้ตรงกับยอดด้านบน จากนั้นอัปโหลดสลิป ระบบจะตรวจสอบกับ SlipOK ก่อนเครดิตเข้ากระเป๋า</p>
            <input type="file" id="walletSlipFile" accept="image/jpeg,image/png,image/webp" hidden onchange="handleWalletSlip(this)">
            <button class="btn btn-ghost w100" onclick="$('walletSlipFile').click()">📤 เลือกสลิป</button>
            <button class="btn btn-primary w100" id="walletVerifyBtn" style="margin-top:8px" onclick="verifyWalletTopup()" disabled>ยืนยันการเติมเงิน</button>
            <div id="walletTopupStatus" class="status-box" style="margin-top:10px"></div>
          </div>
        </section>
        <section>
          <h3 style="margin:0 0 10px">ประวัติ Wallet</h3>
          <div class="wallet-transactions" id="walletTransactions"><div class="empty-state">กำลังโหลด...</div></div>
        </section>
      </div>
    </div>
  </div>
</div>

<!-- MODALS (Auth, Terms, Edit Profile, Product, Detail) -->
<div id="authModal" class="modal" onclick="if(event.target===this)closeModal('authModal')">
  <div class="modal-box">
    <button class="x modal-close" onclick="closeModal('authModal')" aria-label="Close modal">✕</button>
    <h2 id="authTitle" data-i18n="auth_login_title">เข้าสู่ระบบ</h2>
    <div id="signUpFields" style="display:none">
      <div class="form-group"><label data-i18n="label_profile">โปรไฟล์</label>
        <input type="text" id="authUsername" data-i18n-placeholder="ph_username" placeholder="ชื่อผู้ใช้ / ชื่อผู้สร้าง">
        <input type="text" id="authIgn" data-i18n-placeholder="ph_ign" placeholder="Minecraft IGN" style="margin-top:8px">
        <input type="tel" id="authPhone" data-i18n-placeholder="ph_phone" placeholder="เบอร์โทรศัพท์ (เช่น 0812345678)" style="margin-top:8px" inputmode="tel"></div>
      <div class="form-group"><label data-i18n="label_account_type">ประเภทบัญชี</label>
        <div class="role-pick">
          <button type="button" class="role-opt active" data-role="member" onclick="pickRole('member')" data-i18n="role_member"> สมาชิก</button>
          <button type="button" class="role-opt" data-role="creator" onclick="pickRole('creator')" data-i18n="role_creator">🛠️ ผู้สร้าง</button>
        </div>
        <p class="hint" data-i18n="hint_creator">ผู้สร้างสามารถอัปโหลดและขายแอดออนได้</p></div>
      <div class="form-group">
        <label class="terms-check"><input type="checkbox" id="authTerms"> <span data-i18n="terms_check">ฉันอ่านและยอมรับ <a onclick="event.stopPropagation();openTermsModal()">ข้อตกลงการใช้งาน</a> และนโยบายความเป็นส่วนตัว</span></label>
      </div>
    </div>
    <div class="form-group"><label data-i18n="label_login_info">ข้อมูลเข้าสู่ระบบ</label>
      <input type="email" id="authEmail" data-i18n-placeholder="ph_email" placeholder="ที่อยู่อีเมล">
      <input type="password" id="authPassword" data-i18n-placeholder="ph_password" placeholder="รหัสผ่าน" style="margin-top:8px">
      <input type="password" id="authConfirmPassword" data-i18n-placeholder="ph_confirm_password" placeholder="ยืนยันรหัสผ่าน" style="display:none;margin-top:8px"></div>
    <button class="btn btn-primary w100" id="authSubmit" onclick="handleAuth()" data-i18n="btn_confirm">ยืนยัน</button>
    <p class="auth-toggle" id="authToggleText" onclick="toggleAuthMode()" data-i18n="auth_toggle_signup">ยังไม่มีบัญชี? สมัครสมาชิก</p>
  </div>
</div>

<div id="termsModal" class="modal" onclick="if(event.target===this)closeModal('termsModal')">
  <div class="modal-box">
    <button class="x modal-close" onclick="closeModal('termsModal')" aria-label="Close modal">✕</button>
    <h2 data-i18n="terms_title">📜 ข้อตกลงการใช้งาน</h2>
    <div class="terms-body">
      <p data-i18n="terms_p1">ยินดีต้อนรับสู่ MC Store การใช้งานเว็บไซต์นี้ถือว่าคุณยอมรับข้อตกลงต่อไปนี้</p>
      <h4 data-i18n="terms_h1">1. การซื้อและดาวน์โหลด</h4>
      <p data-i18n="terms_p2">สินค้าที่ซื้อแล้วจะอยู่ในคลังของคุณเพื่อการใช้งานส่วนตัว ห้ามแจกจ่ายหรือขายต่อไฟล์แอดออนโดยไม่ได้รับอนุญาตจากเจ้าของผลงาน</p>
      <h4 data-i18n="terms_h2">2. การชำระเงิน</h4>
      <p data-i18n="terms_p3">การชำระเงินดำเนินการผ่าน PromptPay และตรวจสอบด้วยสลิปการโอน ยอดเงินต้องตรงกับราคาสินค้า</p>
      <h4 data-i18n="terms_h3">3. ผู้สร้างและเนื้อหา</h4>
      <p data-i18n="terms_p4">ผู้สร้างต้องเป็นเจ้าของลิขสิทธิ์ในเนื้อหาที่อัปโหลด ทีมงานขอสงวนสิทธิ์นำเนื้อหาที่ละเมิดลิขสิทธิ์ออกจากระบบ</p>
      <h4 data-i18n="terms_h4">4. บัญชีผู้ใช้</h4>
      <p data-i18n="terms_p5">คุณรับผิดชอบในการเก็บรักษารหัสผ่านและข้อมูลบัญชีของตนเอง รวมถึงเบอร์โทรศัพท์ที่ลงทะเบียนไว้</p>
      <h4 data-i18n="terms_h5">5. การคืนเงิน</h4>
      <p data-i18n="terms_p6">สินค้าเป็นเนื้อหาดิจิทัล ไม่สามารถขอคืนเงินได้หลังจากดาวน์โหลดแล้ว ยกเว้นกรณีที่ไฟล์เสียหายหรือไม่ตรงกับคำอธิบาย</p>
    </div>
    <button class="btn btn-primary w100" style="margin-top:16px" onclick="closeModal('termsModal')" data-i18n="btn_understand">เข้าใจแล้ว ✓</button>
  </div>
</div>

<div id="editProfileModal" class="modal" onclick="if(event.target===this)closeModal('editProfileModal')">
  <div class="modal-box">
    <button class="x modal-close" onclick="closeModal('editProfileModal')" aria-label="Close modal">✕</button>
    <h2 data-i18n="edit_profile_title">✏️ แก้ไขโปรไฟล์</h2>
    <div class="form-group"><label data-i18n="label_username">ชื่อผู้ใช้</label><input type="text" id="epUsername"></div>
    <div class="form-group"><label>Minecraft IGN</label><input type="text" id="epIgn"></div>
    <div class="form-group"><label data-i18n="label_phone">เบอร์โทรศัพท์</label><input type="tel" id="epPhone" inputmode="tel"></div>
    <button class="btn btn-primary w100" onclick="saveProfile()" data-i18n="btn_save">บันทึก</button>
  </div>
</div>

<div id="productModal" class="modal" onclick="if(event.target===this)closeModal('productModal')">
  <div class="modal-box">
    <button class="x modal-close" onclick="closeModal('productModal')" aria-label="Close modal">✕</button>
    <h2 id="modalProductTitle" data-i18n="modal_upload_title">อัปโหลดแอดออน</h2>
    <form id="productForm">
      <input type="hidden" id="editProductId">
      <div class="form-group"><label data-i18n="label_addon_name">ชื่อแอดออน</label><input type="text" id="pName" data-i18n-placeholder="ph_addon_name" placeholder="เช่น Epic Swords Pack" required></div>
      <div class="form-group"><label data-i18n="label_desc">คำอธิบาย</label>
        <textarea id="pDesc" rows="4" data-i18n-placeholder="ph_desc" placeholder="อธิบายแอดออนของคุณ...&#10;&#10;- จุดเด่นหนึ่ง&#10;- จุดเด่นสอง"></textarea>
        <p class="hint" data-i18n="hint_desc">ขึ้นบรรทัดใหม่ได้ • เริ่มบรรทัดด้วย "- " เพื่อทำหัวข้อย่อย</p></div>
      <div class="form-group" style="display:grid;grid-template-columns:1fr 1fr;gap:12px">
        <div><label data-i18n="label_price">ราคา (บาท)</label><input type="number" step="0.01" id="pPrice" placeholder="0.00" required></div>
        <div><label data-i18n="label_category">หมวดหมู่</label><select id="pCategory"><option>Addons</option><option>Worlds</option><option>Items</option><option>Textures</option><option>Other</option></select></div>
      </div>
      <div class="form-group"><label data-i18n="label_thumb">ภาพปก</label>
        <div class="file-zone" id="pThumbZone" onclick="event.stopPropagation();document.getElementById('pThumb').click()">
          <p id="thumbHint" data-i18n="ph_thumb_zone">🖼️ คลิกหรือวางรูป</p><img id="thumbPrev" class="prev" alt="Thumbnail preview"></div>
        <input type="file" id="pThumb" accept="image/*" hidden><p class="hint" data-i18n="hint_thumb">แนะนำอัตราส่วน 16:9</p></div>
      <div class="form-group"><label data-i18n="label_file">ไฟล์แอดออน</label>
        <div class="file-zone" id="pFileZone" onclick="event.stopPropagation();document.getElementById('pFile').click()">
          <p id="fileHint" data-i18n="ph_file_zone">📦 คลิกหรือวางไฟล์แอดออน</p></div>
        <input type="file" id="pFile" hidden><p class="hint" data-i18n="hint_file">.mcaddon, .mcpack, .mcworld, .zip (สูงสุด 4MB)</p>
        <p class="file-error" id="fileError"></p></div>
      <button type="submit" class="btn btn-primary w100" data-i18n="btn_publish">บันทึก & เผยแพร่</button>
    </form>
    <div class="media-manager" id="mediaManager" style="display:none">
      <h4 data-i18n="media_title">📸 ภาพตัวอย่าง</h4>
      <div class="media-grid" id="mediaGrid"></div>
      <div class="file-zone" id="previewZone" onclick="event.stopPropagation();document.getElementById('previewFiles').click()">
        <p data-i18n="ph_preview_zone">🖼️ เพิ่มรูปตัวอย่าง (สูงสุด 5 รูปต่อครั้ง)</p></div>
      <input type="file" id="previewFiles" accept="image/*" multiple hidden>
      <div class="yt-add">
        <input type="text" id="ytUrl" data-i18n-placeholder="ph_yt_url" placeholder="ลิงก์ YouTube (วางลิงก์)">
        <button type="button" class="btn btn-sm btn-ghost" onclick="addYouTube()" data-i18n="btn_add_video">+ วิดีโอ</button>
      </div>
      <p class="hint" data-i18n="hint_media">สูงสุด 8 รายการต่อแอดออน (รูป + วิดีโอ)</p>
    </div>
  </div>
</div>

<div id="detailModal" class="modal detail-modal" onclick="if(event.target===this)closeModal('detailModal')">
  <div class="modal-box">
    <button class="x modal-close" style="top:10px;right:10px;z-index:10;position:absolute" onclick="closeModal('detailModal')" aria-label="Close detail">✕</button>
    <div class="gallery" id="detailGallery">
      <div class="gallery-main" id="galleryMain"></div>
      <button class="gallery-nav prev" onclick="galleryNav(-1)" aria-label="Previous image">◂</button>
      <button class="gallery-nav next" onclick="galleryNav(1)" aria-label="Next image">▸</button>
    </div>
    <div class="gallery-strip" id="galleryStrip"></div>
    <div class="detail-body" id="detailBody"></div>
  </div>
</div>

<div class="toasts" id="toastContainer"></div>

<script>
  const SUPABASE_URL = 'https://czuqcewdobkobohavbwo.supabase.co';
  const SUPABASE_ANON_KEY = 'sb_publishable_2vycFL8nvwoEpWCW3oEYBQ_RqEnIIJF';
  const supabaseClient = supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

  const MAIN_CATS = ['Addons','Worlds','Items','Textures'];
  const CATS = ['All', ...MAIN_CATS, 'Other'];
  const CAT_LABELS = { All:'ทั้งหมด', Addons:'แอดออน', Worlds:'โลก', Items:'ไอเทม', Textures:'เทกซ์เจอร์', Other:'อื่นๆ' };
  const CAT_LABELS_EN = { All:'All', Addons:'Addons', Worlds:'Worlds', Items:'Items', Textures:'Textures', Other:'Other' };
  const normCat = c => MAIN_CATS.includes(c) ? c : 'Other';

  let currentUser = null, isSignUp = false, allProducts = [], currentSort = 'new', currentCategory = 'All';
  const STORE_PAGE_SIZE = 24;
  let storeNextOffset = 0, storeHasMore = false, storePageLoading = false;
  let storeRequestId = 0, storeAbortController = null;
  let cart = (() => { try { return JSON.parse(localStorage.getItem('mc_cart') || '[]'); } catch { return []; } })();
  let paymentMethod = 'wallet';
  let walletBalance = 0;
  let walletTransactions = [];
  let walletTopupAmount = 0;
  let walletTopupSlip = null;
  let favorites = (() => { try { return JSON.parse(localStorage.getItem('mc_favorites') || '[]'); } catch { return []; } })();
  let recentProducts = (() => { try { return JSON.parse(localStorage.getItem('mc_recent') || '[]'); } catch { return []; } })();
  let galleryItems = [], galleryIdx = 0;
  let _userPurchases = null;
  let selectedRole = 'member';
  let pendingPreviews = [], pendingYouTube = [];
  let currentCheckoutStep = 1;
  let uploadedSlip = null;

  let currentLang = localStorage.getItem('mc_lang') || 'th';

  const translations = {
    th: {
      menu_explore: "สำรวจ", menu_studio: "สตูดิโอผู้สร้าง", menu_library: "คลังของฉัน", menu_profile: "โปรไฟล์", menu_login: "เข้าสู่ระบบ / สมัครสมาชิก",
      nav_explore: "สำรวจ", nav_studio: "สตูดิโอ", nav_library: "คลัง", nav_profile: "โปรไฟล์",
      btn_login: "เข้าสู่ระบบ", cart_btn: "ตะกร้า", btn_skip: "ข้าม →",
      hero_subtitle: "ตลาดกลางแอดออน Minecraft ที่ใหญ่ที่สุดในไทย<br>ดาวน์โหลดง่าย ปลอดภัย จ่ายผ่าน PromptPay",
      hero_cta_explore: "เริ่มสำรวจร้านค้า", hero_cta_learn: "เรียนรู้เพิ่มเติม", hero_scroll: "เลื่อนลงเพื่อดูเพิ่มเติม",
      feat_title: "ทำไมต้อง MC Store?", feat_subtitle: "แพลตฟอร์มที่ออกแบบมาเพื่อชุมชน Minecraft โดยเฉพาะ",
      feat_1_title: "ผู้สร้างยืนยันตัวตน", feat_1_desc: "ทุกแอดออนมาจากผู้สร้างที่ผ่านการตรวจสอบ ไม่มีไวรัสหรือมัลแวร์แฝง ปลอดภัย 100%",
      feat_2_title: "ดาวน์โหลดทันที", feat_2_desc: "ชำระเงินเสร็จ รับไฟล์ทันที ไม่ต้องรอ ไม่ต้องกดรับของ ระบบอัตโนมัติ 24/7",
      feat_3_title: "ชำระเงินปลอดภัย", feat_3_desc: "รองรับ PromptPay ตรวจสอบสลิปอัตโนมัติ ไม่ต้องส่งเลขที่บัญชีให้วุ่นวาย",
      feat_4_title: "มีแอดออนฟรี", feat_4_desc: "มีแอดออนคุณภาพให้ดาวน์โหลดฟรีมากมาย ไม่ต้องเสียเงินก็สนุกได้",
      feat_5_title: "คลังส่วนตัว", feat_5_desc: "เข้าถึงแอดออนที่ซื้อแล้วได้ตลอดชีพ ดาวน์โหลดซ้ำได้ไม่จำกัด",
      feat_6_title: "สำหรับผู้สร้าง", feat_6_desc: "ขายแอดออนของคุณเอง รับรายได้จริง ระบบจัดการง่าย มี Dashboard ครบครัน",
      how_title: "วิธีใช้งาน", how_subtitle: "เพียง 3 ขั้นตอน ก็เริ่มสนุกกับแอดออนใหม่ๆ ได้แล้ว",
      how_1_title: "ค้นหาแอดออน", how_1_desc: "เรียกดูแอดออนจากหมวดหมู่ต่างๆ หรือใช้ช่องค้นหาเพื่อหาสิ่งที่คุณต้องการ",
      how_2_title: "ชำระเงิน", how_2_desc: "สแกน QR PromptPay โอนเงิน แล้วอัปโหลดสลิป ระบบจะตรวจสอบอัตโนมัติ",
      how_3_title: "ดาวน์โหลด", how_3_desc: "รับไฟล์ทันทีหลังตรวจสอบเสร็จ นำไปใส่ใน Minecraft และเริ่มเล่น!",
      stat_addons: "แอดออน", stat_creators: "ผู้สร้าง", stat_downloads: "ดาวน์โหลด", stat_users: "ผู้ใช้",
      feat_preview_title: "แอดออนยอดนิยม", feat_preview_subtitle: "ตัวอย่างแอดออนที่น่าสนใจจากร้านค้าของเรา",
      favorites_title: "รายการโปรด", favorites_subtitle: "สินค้าที่คุณบันทึกไว้", recent_title: "ดูล่าสุด", recent_subtitle: "กลับไปดูสินค้าที่คุณสนใจ",
      cta_title: "พร้อมเริ่มผจญภัยหรือยัง?", cta_desc: "เข้าร่วมชุมชน Minecraft ที่ใหญ่ที่สุดในไทย<br>ค้นหาแอดออนใหม่ๆ และอัปเกรดประสบการณ์การเล่นของคุณ", cta_btn: "เข้าสู่ MC Store",
      search_placeholder: "ค้นหาแอดออน...", sort_new: "ใหม่ล่าสุด", sort_price_asc: "ราคา ↑", sort_price_desc: "ราคา ↓",
      dash_revenue: "รายได้รวม", dash_revenue_desc: "รายได้สะสมทั้งหมด", dash_downloads: "ยอดดาวน์โหลด", dash_downloads_desc: "คำสั่งซื้อที่ตรวจสอบแล้ว", dash_active: "แอดออนที่ขายอยู่", dash_active_desc: "เปิดขายในร้าน", dash_weekly_sales: "ยอดขาย 7 วันล่าสุด", dash_weekly_sales_sub: "ดูแนวโน้มคำสั่งซื้อรายวัน", dash_top_products: "สินค้าขายดี", dash_top_products_sub: "จัดอันดับจากยอดขายทั้งหมด",
      dz_title: "ลาก&วางแอดออนของคุณที่นี่", dz_desc: ".mcaddon • .mcpack • .mcworld • .zip — หรือคลิกเพื่อเลือกไฟล์",
      dash_my_addons: "แอดออนของคุณ", btn_add_addon: "+ เพิ่มแอดออน", lib_title: "แอดออนที่ซื้อแล้ว", profile_title: "โปรไฟล์ของฉัน",
      cart_title: "ตะกร้าของคุณ 🛒", step_items: "สินค้า", step_payment: "ชำระเงิน", step_done: "เสร็จสิ้น",
      cart_empty: "ตะกร้าว่างเปล่า", btn_shop_now: "ไปช้อปปิ้ง →", summary_title: "สรุปคำสั่งซื้อ", summary_total: "ยอดรวมทั้งหมด",
      pay_method_title: "💳 วิธีการชำระเงิน", pay_method_desc: "สแกนและโอนผ่านแอปธนาคาร",
      qr_amount: "ยอดที่ต้องโอน", qr_hint: "⏱️ กรุณาโอนให้ตรงยอดภายใน 15 นาที",
      slip_upload_title: "อัปโหลดสลิปการโอนเงิน", slip_upload_hint: "คลิกหรือลากไฟล์มาวางที่นี่", btn_remove: "ลบ",
      success_title: "ชำระเงินสำเร็จ! 🎉", success_desc: "ระบบกำลังตรวจสอบสลิปการโอน<br>แอดออนจะปรากฏในคลังของคุณทันที",
      btn_go_library: "📚 ไปที่คลังของฉัน", btn_shop_more: "🛍️ ซื้อเพิ่ม",
      total_items: "ยอดรวม", total_items_unit: "รายการ", btn_proceed: "ดำเนินการชำระเงิน →", btn_back: "← กลับไปแก้ไข", btn_confirm_pay: "ยืนยันการชำระเงิน ✓", footer_thanks: "ขอบคุณที่ใช้บริการ MC Store ❤️",
      auth_login_title: "เข้าสู่ระบบ", label_profile: "โปรไฟล์", ph_username: "ชื่อผู้ใช้ / ชื่อผู้สร้าง", ph_ign: "Minecraft IGN", ph_phone: "เบอร์โทรศัพท์ (เช่น 0812345678)",
      label_account_type: "ประเภทบัญชี", role_member: "สมาชิก", role_creator: "🛠️ ผู้สร้าง", hint_creator: "ผู้สร้างสามารถอัปโหลดและขายแอดออนได้",
      terms_check: 'ฉันอ่านและยอมรับ <a onclick="event.stopPropagation();openTermsModal()">ข้อตกลงการใช้งาน</a> และนโยบายความเป็นส่วนตัว',
      label_login_info: "ข้อมูลเข้าสู่ระบบ", ph_email: "ที่อยู่อีเมล", ph_password: "รหัสผ่าน", ph_confirm_password: "ยืนยันรหัสผ่าน",
      btn_confirm: "ยืนยัน", auth_toggle_signup: "ยังไม่มีบัญชี? สมัครสมาชิก", auth_toggle_login: "มีบัญชีแล้ว? เข้าสู่ระบบ",
      terms_title: "📜 ข้อตกลงการใช้งาน", terms_p1: "ยินดีต้อนรับสู่ MC Store การใช้งานเว็บไซต์นี้ถือว่าคุณยอมรับข้อตกลงต่อไปนี้",
      terms_h1: "1. การซื้อและดาวน์โหลด", terms_p2: "สินค้าที่ซื้อแล้วจะอยู่ในคลังของคุณเพื่อการใช้งานส่วนตัว ห้ามแจกจ่ายหรือขายต่อไฟล์แอดออนโดยไม่ได้รับอนุญาตจากเจ้าของผลงาน",
      terms_h2: "2. การชำระเงิน", terms_p3: "การชำระเงินดำเนินการผ่าน PromptPay และตรวจสอบด้วยสลิปการโอน ยอดเงินต้องตรงกับราคาสินค้า",
      terms_h3: "3. ผู้สร้างและเนื้อหา", terms_p4: "ผู้สร้างต้องเป็นเจ้าของลิขสิทธิ์ในเนื้อหาที่อัปโหลด ทีมงานขอสงวนสิทธิ์นำเนื้อหาที่ละเมิดลิขสิทธิ์ออกจากระบบ",
      terms_h4: "4. บัญชีผู้ใช้", terms_p5: "คุณรับผิดชอบในการเก็บรักษารหัสผ่านและข้อมูลบัญชีของตนเอง รวมถึงเบอร์โทรศัพท์ที่ลงทะเบียนไว้",
      terms_h5: "5. การคืนเงิน", terms_p6: "สินค้าเป็นเนื้อหาดิจิทัล ไม่สามารถขอคืนเงินได้หลังจากดาวน์โหลดแล้ว ยกเว้นกรณีที่ไฟล์เสียหายหรือไม่ตรงกับคำอธิบาย",
      btn_understand: "เข้าใจแล้ว ✓", edit_profile_title: "✏️ แก้ไขโปรไฟล์", label_username: "ชื่อผู้ใช้", label_phone: "เบอร์โทรศัพท์", btn_save: "บันทึก",
      modal_upload_title: "อัปโหลดแอดออน", label_addon_name: "ชื่อแอดออน", ph_addon_name: "เช่น Epic Swords Pack", label_desc: "คำอธิบาย",
      ph_desc: "อธิบายแอดออนของคุณ...\n\n- จุดเด่นหนึ่ง\n- จุดเด่นสอง", hint_desc: "ขึ้นบรรทัดใหม่ได้ • เริ่มบรรทัดด้วย '- ' เพื่อทำหัวข้อย่อย",
      label_price: "ราคา (บาท)", label_category: "หมวดหมู่", label_thumb: "ภาพปก", ph_thumb_zone: "🖼️ คลิกหรือวางรูป", hint_thumb: "แนะนำอัตราส่วน 16:9",
      label_file: "ไฟล์แอดออน", ph_file_zone: "📦 คลิกหรือวางไฟล์แอดออน", hint_file: ".mcaddon, .mcpack, .mcworld, .zip (สูงสุด 4MB)",
      btn_publish: "บันทึก & เผยแพร่", media_title: "📸 ภาพตัวอย่าง", ph_preview_zone: "🖼️ เพิ่มรูปตัวอย่าง (สูงสุด 5 รูปต่อครั้ง)",
      ph_yt_url: "ลิงก์ YouTube (วางลิงก์)", btn_add_video: "+ วิดีโอ", hint_media: "สูงสุด 8 รายการต่อแอดออน (รูป + วิดีโอ)",
      toast_success: "✅", toast_error: "❌", toast_warn: "⚠️",
      msg_welcome: "ยินดีต้อนรับ", msg_logout: "ออกจากระบบแล้ว", msg_session_expired: "เซสชันหมดอายุ กรุณาเข้าสู่ระบบใหม่",
      msg_already_owned: "มีอยู่ในคลังของคุณแล้ว", msg_in_cart: "อยู่ในตะกร้าแล้ว", msg_added_cart: "เพิ่มลงตะกร้าแล้ว",
      msg_claim_free: "รับฟรี", msg_claim_success: "รับแล้ว! เช็กได้ที่คลังเลย", msg_claim_failed: "รับไม่สำเร็จ ลองใหม่อีกครั้ง",
      msg_network_error: "เครือข่ายขัดข้อง", msg_empty_cart: "ตะกร้าว่างเปล่า", msg_login_to_pay: "เข้าสู่ระบบเพื่อชำระเงิน", wallet: "กระเป๋าเงิน", wallet_balance: "ยอดคงเหลือ", wallet_insufficient: "ยอดเงินใน Wallet ไม่พอ", wallet_paid: "ชำระด้วย Wallet สำเร็จ", wallet_topup_success: "เติมเงินเข้า Wallet สำเร็จ",
      msg_upload_image_only: "กรุณาอัปโหลดไฟล์รูปภาพเท่านั้น", msg_upload_success: "อัปโหลดสลิปสำเร็จ ✓",
      msg_upload_slip_req: "กรุณาอัปโหลดสลิปการโอน", msg_verifying: "⏳ กำลังตรวจสอบ...", msg_verify_success: "ชำระเงินสำเร็จ! 🎉",
      msg_verify_failed: "ตรวจสอบไม่ผ่าน", msg_creator_mode: "🎉 คุณเป็นผู้สร้างแล้ว!", msg_profile_saved: "บันทึกโปรไฟล์แล้ว!",
      msg_phone_invalid: "เบอร์โทรไม่ถูกต้อง", msg_username_req: "ใส่ชื่อผู้ใช้", msg_terms_req: "กรุณายอมรับข้อตกลงการใช้งาน",
      msg_pass_mismatch: "รหัสผ่านไม่ตรงกัน", msg_pass_short: "รหัสผ่านต้องอย่างน้อย 6 ตัว", msg_fill_all: "กรอกข้อมูลให้ครบ"
    },
    en: {
      menu_explore: "Explore", menu_studio: "Creator Studio", menu_library: "My Library", menu_profile: "Profile", menu_login: "Login / Sign Up",
      nav_explore: "Explore", nav_studio: "Studio", nav_library: "Library", nav_profile: "Profile",
      btn_login: "Login", cart_btn: "Cart", btn_skip: "Skip →",
      hero_subtitle: "The largest Minecraft Addon marketplace in Thailand<br>Easy download, safe, pay via PromptPay",
      hero_cta_explore: "Start Exploring", hero_cta_learn: "Learn More", hero_scroll: "Scroll down to see more",
      feat_title: "Why MC Store?", feat_subtitle: "A platform designed specifically for the Minecraft community",
      feat_1_title: "Verified Creators", feat_1_desc: "Every addon comes from verified creators. No viruses or malware, 100% safe.",
      feat_2_title: "Instant Download", feat_2_desc: "Get files immediately after payment. No waiting, fully automated 24/7.",
      feat_3_title: "Secure Payment", feat_3_desc: "Supports PromptPay with automatic slip verification. No hassle.",
      feat_4_title: "Free Addons", feat_4_desc: "Lots of high-quality free addons available. Have fun without spending.",
      feat_5_title: "Personal Library", feat_5_desc: "Lifetime access to purchased addons. Unlimited redownloads.",
      feat_6_title: "For Creators", feat_6_desc: "Sell your own addons, earn real revenue. Easy management with a full Dashboard.",
      how_title: "How It Works", how_subtitle: "Just 3 steps to start enjoying new addons",
      how_1_title: "Find Addons", how_1_desc: "Browse categories or use the search bar to find what you need.",
      how_2_title: "Payment", how_2_desc: "Scan QR PromptPay, transfer, and upload the slip. The system verifies automatically.",
      how_3_title: "Download", how_3_desc: "Get the file instantly after verification, put it in Minecraft, and start playing!",
      stat_addons: "Addons", stat_creators: "Creators", stat_downloads: "Downloads", stat_users: "Users",
      feat_preview_title: "Popular Addons", feat_preview_subtitle: "Interesting addons from our store",
      favorites_title: "Favorites", favorites_subtitle: "Products you saved", recent_title: "Recently viewed", recent_subtitle: "Pick up where you left off",
      cta_title: "Ready for an adventure?", cta_desc: "Join the largest Minecraft community in Thailand<br>Find new addons and upgrade your gameplay experience.", cta_btn: "Enter MC Store",
      search_placeholder: "Search addons...", sort_new: "Newest", sort_price_asc: "Price ↑", sort_price_desc: "Price ↓",
      dash_revenue: "Total Revenue", dash_revenue_desc: "All-time earnings", dash_downloads: "Downloads", dash_downloads_desc: "Verified orders", dash_active: "Active Addons", dash_active_desc: "Currently selling", dash_weekly_sales: "Last 7 days", dash_weekly_sales_sub: "Daily order trend", dash_top_products: "Top products", dash_top_products_sub: "Ranked by total sales",
      dz_title: "Drag & Drop your addon here", dz_desc: ".mcaddon • .mcpack • .mcworld • .zip — or click to select",
      dash_my_addons: "Your Addons", btn_add_addon: "+ Add Addon", lib_title: "Purchased Addons", profile_title: "My Profile",
      cart_title: "Your Cart 🛒", step_items: "Items", step_payment: "Payment", step_done: "Done",
      cart_empty: "Your cart is empty", btn_shop_now: "Go Shopping →", summary_title: "Order Summary", summary_total: "Total Amount",
      pay_method_title: "💳 Payment Method", pay_method_desc: "Scan and transfer via Banking App",
      qr_amount: "Amount to transfer", qr_hint: "⏱️ Please transfer the exact amount within 15 minutes",
      slip_upload_title: "Upload Transfer Slip", slip_upload_hint: "Click or drag file here", btn_remove: "Remove",
      success_title: "Payment Successful! 🎉", success_desc: "The system is verifying your slip.<br>The addon will appear in your library shortly.",
      btn_go_library: "📚 Go to My Library", btn_shop_more: "🛍️ Shop More",
      total_items: "Total", total_items_unit: "items", btn_proceed: "Proceed to Payment →", btn_back: "← Back to Edit", btn_confirm_pay: "Confirm Payment ✓", footer_thanks: "Thank you for using MC Store ❤️",
      auth_login_title: "Login", label_profile: "Profile", ph_username: "Username / Creator Name", ph_ign: "Minecraft IGN", ph_phone: "Phone Number (e.g., 0812345678)",
      label_account_type: "Account Type", role_member: "Member", role_creator: "🛠️ Creator", hint_creator: "Creators can upload and sell addons.",
      terms_check: 'I have read and agree to the <a onclick="event.stopPropagation();openTermsModal()">Terms of Service</a> and Privacy Policy',
      label_login_info: "Login Information", ph_email: "Email Address", ph_password: "Password", ph_confirm_password: "Confirm Password",
      btn_confirm: "Confirm", auth_toggle_signup: "Don't have an account? Sign up", auth_toggle_login: "Already have an account? Login",
      terms_title: "📜 Terms of Service", terms_p1: "Welcome to MC Store. By using this website, you agree to the following terms.",
      terms_h1: "1. Purchase and Download", terms_p2: "Purchased items are in your library for personal use. Do not distribute or resell addon files without the creator's permission.",
      terms_h2: "2. Payment", terms_p3: "Payments are processed via PromptPay and verified by transfer slip. The amount must match the product price.",
      terms_h3: "3. Creators and Content", terms_p4: "Creators must own the copyright to the uploaded content. We reserve the right to remove infringing content.",
      terms_h4: "4. User Accounts", terms_p5: "You are responsible for keeping your password and account information, including registered phone numbers, secure.",
      terms_h5: "5. Refunds", terms_p6: "Products are digital goods. No refunds after download, except in cases of corrupted files or misrepresentation.",
      btn_understand: "Understood ✓", edit_profile_title: "✏️ Edit Profile", label_username: "Username", label_phone: "Phone Number", btn_save: "Save",
      modal_upload_title: "Upload Addon", label_addon_name: "Addon Name", ph_addon_name: "e.g., Epic Swords Pack", label_desc: "Description",
      ph_desc: "Describe your addon...\n\n- Feature one\n- Feature two", hint_desc: "Line breaks allowed • Start line with '- ' for bullet points",
      label_price: "Price (THB)", label_category: "Category", label_thumb: "Thumbnail", ph_thumb_zone: "🖼️ Click or drop image", hint_thumb: "16:9 aspect ratio recommended",
      label_file: "Addon File", ph_file_zone: "📦 Click or drop addon file", hint_file: ".mcaddon, .mcpack, .mcworld, .zip (Max 4MB)",
      btn_publish: "Save & Publish", media_title: "📸 Preview Images", ph_preview_zone: "🖼️ Add preview images (Max 5 at a time)",
      ph_yt_url: "YouTube Link (paste URL)", btn_add_video: "+ Video", hint_media: "Max 8 items per addon (images + videos)",
      toast_success: "✅", toast_error: "❌", toast_warn: "⚠️",
      msg_welcome: "Welcome", msg_logout: "Logged out", msg_session_expired: "Session expired. Please log in again.",
      msg_already_owned: "You already own this in your library", msg_in_cart: "Already in cart", msg_added_cart: "added to cart",
      msg_claim_free: "Claim Free", msg_claim_success: "Claimed! Check your library.", msg_claim_failed: "Claim failed. Please try again.",
      msg_network_error: "Network error", msg_empty_cart: "Cart is empty", msg_login_to_pay: "Please log in to checkout", wallet: "Wallet", wallet_balance: "Balance", wallet_insufficient: "Insufficient wallet balance", wallet_paid: "Paid with wallet", wallet_topup_success: "Wallet top-up successful",
      msg_upload_image_only: "Please upload an image file only", msg_upload_success: "Slip uploaded successfully ✓",
      msg_upload_slip_req: "Please upload the transfer slip", msg_verifying: "⏳ Verifying...", msg_verify_success: "Payment successful! 🎉",
      msg_verify_failed: "Verification failed", msg_creator_mode: "🎉 You are now a Creator!", msg_profile_saved: "Profile saved!",
      msg_phone_invalid: "Invalid phone number", msg_username_req: "Please enter a username", msg_terms_req: "Please accept the Terms of Service",
      msg_pass_mismatch: "Passwords do not match", msg_pass_short: "Password must be at least 6 characters", msg_fill_all: "Please fill in all fields"
    }
  };

  function t(key) { return translations[currentLang][key] || key; }

  function updateLanguage(lang) {
    currentLang = lang;
    localStorage.setItem('mc_lang', lang);
    document.documentElement.lang = lang;
    document.querySelectorAll('[data-i18n]').forEach(el => {
      const key = el.getAttribute('data-i18n');
      if (translations[lang][key]) {
        if (translations[lang][key].includes('<')) el.innerHTML = translations[lang][key];
        else el.textContent = translations[lang][key];
      }
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach(el => {
      const key = el.getAttribute('data-i18n-placeholder');
      if (translations[lang][key]) el.placeholder = translations[lang][key];
    });
    const langToggle = $('langToggle');
    if (langToggle) langToggle.textContent = lang === 'th' ? '🇬🇧 EN' : '🇹🇭 TH';
    buildChips();
    if (allProducts.length > 0) applyFilters();
    renderCart();
  }

  function toggleLanguage() {
    const newLang = currentLang === 'th' ? 'en' : 'th';
    updateLanguage(newLang);
  }

  async function initAuth() {
  try {
    const { data: { session } } = await supabaseClient.auth.getSession();
    if (session?.user) {
      currentUser = session.user;
      updateAuthUI();
      // Render auth state immediately; ownership/library hydrate in the background.
      refreshOwnershipState({ refreshLibrary: true }).catch(() => {});
      refreshWallet().catch(() => {});
      loadCreatorProducts();
    }
  } catch (e) {
    console.error('Init auth error:', e);
  }
  
  supabaseClient.auth.onAuthStateChange(async (event, session) => {
    if (event === 'SIGNED_IN' && session?.user) {
      currentUser = session.user;
      updateAuthUI();
      closeModal('authModal');
      showToast(`${t('msg_welcome')}, ${currentUser.user_metadata?.username || 'User'}!`);
      refreshOwnershipState({ refreshLibrary: true }).catch(() => {});
      refreshWallet().catch(() => {});
      loadCreatorProducts();
    } else if (event === 'SIGNED_OUT') {
      currentUser = null;
      window._creatorProducts = {};
      _userPurchases = [];
      walletBalance = 0; walletTransactions = []; updateWalletUI();
      ownershipRefreshPromise = null;
      // Revoke client-side ownership immediately. Do not leave the previous
      // account's library or Owned buttons visible after logout.
      clearUserLibraryUI();
      renderProductCards();
      updateAuthUI();
      showToast(t('msg_logout'));
    } else if (event === 'TOKEN_REFRESHED' && session?.user) {
      currentUser = session.user;
      updateAuthUI();
    }
  });
}

  let storeLoadPromise = null;
  let realtimeRefreshTimer = null;
  let realtimeChannels = [];

  function scheduleStoreRefresh() {
    clearTimeout(realtimeRefreshTimer);
    realtimeRefreshTimer = setTimeout(() => {
      realtimeRefreshTimer = null;
      applyFilters();
    }, 80);
  }

  function clearUserLibraryUI() {
    const grid = $('libraryGrid');
    if (!grid) return;
    grid.replaceChildren();
    grid.innerHTML = `<div class="empty-state"><div class="icon">🔐</div><h3>${currentLang === 'th' ? 'เข้าสู่ระบบเพื่อดูคลังของฉัน' : 'Log in to view your library'}</h3><button class="btn btn-primary btn-sm" onclick="openAuth('login')">${currentLang === 'th' ? 'เข้าสู่ระบบ' : 'Log in'}</button></div>`;
  }

  function handleRealtimeProduct(payload) {
    invalidateStoreCache();
    const row = payload.new || payload.old;
    if (!row?.id) return;
    const id = String(row.id);

    if (payload.eventType === 'DELETE') {
      allProducts = allProducts.filter(p => String(p.id) !== id);
      recentProducts = recentProducts.filter(p => String(p.id) !== id);
      if (String(window._detailProductId || '') === id) closeModal('detailModal');
    } else {
      const product = normalizeProduct(row);
      const idx = allProducts.findIndex(p => String(p.id) === id);
      if (idx >= 0) allProducts[idx] = { ...allProducts[idx], ...product };
      else allProducts = [product, ...allProducts];

      // Keep the currently open detail view live when its product changes.
      if (String(window._detailProductId || '') === id && $('detailModal')?.classList.contains('active')) {
        const updated = allProducts.find(p => String(p.id) === id);
        if (updated) openProductDetail(updated);
      }
    }
    scheduleStoreRefresh();

    if ($('dashboardView')?.classList.contains('active')) {
      clearTimeout(window._dashboardRefreshTimer);
      window._dashboardRefreshTimer = setTimeout(() => { loadCreatorProducts(); loadCreatorStats(); }, 120);
    }
  }

  async function handleRealtimePurchase(payload) {
    const purchaseRow = payload.eventType === 'DELETE' ? payload.old : payload.new;
    if (!currentUser || purchaseRow?.user_id !== currentUser.id) return;
    const productId = purchaseRow?.product_id;
    if (payload.eventType === 'DELETE') {
      _userPurchases = (Array.isArray(_userPurchases) ? _userPurchases : []).filter(id => String(id) !== String(productId));
    } else if (productId) {
      if (!Array.isArray(_userPurchases)) _userPurchases = [];
      if (!_userPurchases.some(id => String(id) === String(productId))) _userPurchases.push(productId);
    }
    applyFilters();
    loadUserLibrary({ silent: true }).catch(() => {});
  }

  function handleRealtimeWallet(payload) {
    if (!currentUser) return;
    const row = payload.new || payload.old;
    if (!row || String(row.user_id) !== String(currentUser.id)) return;
    if (payload.eventType === 'UPDATE' || payload.eventType === 'INSERT') {
      if (payload.table === 'wallet_accounts' && row.balance != null) {
        walletBalance = Number(row.balance);
        updateWalletUI();
        renderPaymentSummary();
      }
    }
    // Transactions are refreshed as a small, authoritative read so the UI never
    // has to infer the balance from individual transaction events.
    if (payload.table === 'wallet_transactions') refreshWallet().catch(() => {});
  }

  function setupRealtime() {
    const productsChannel = supabaseClient
      .channel('realtime_products_v2')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'products' }, handleRealtimeProduct)
      .subscribe((status) => console.log('📡 Products Realtime:', status));

    const purchasesChannel = supabaseClient
      .channel('realtime_purchases_v2')
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'purchases' }, handleRealtimePurchase)
      .on('postgres_changes', { event: 'DELETE', schema: 'public', table: 'purchases' }, handleRealtimePurchase)
      .subscribe((status) => console.log('📡 Purchases Realtime:', status));

    const walletChannel = supabaseClient
      .channel('realtime_wallet_v1')
      .on('postgres_changes', { event: '*', schema: 'public', table: 'wallet_accounts' }, handleRealtimeWallet)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'wallet_transactions' }, handleRealtimeWallet)
      .subscribe((status) => console.log('📡 Wallet Realtime:', status));

    realtimeChannels = [productsChannel, purchasesChannel, walletChannel];
  }


  async function refreshWallet() {
    if (!currentUser) { walletBalance = 0; walletTransactions = []; updateWalletUI(); return; }
    try {
      const session = await ensureSession(); if (!session) return;
      const res = await fetch('/api/wallet', { headers: { 'Authorization': `Bearer ${session.access_token}` }, cache: 'no-store' });
      if (!res.ok) return;
      const data = await res.json();
      walletBalance = Number(data.balance || 0); walletTransactions = Array.isArray(data.transactions) ? data.transactions : [];
      updateWalletUI();
    } catch {}
  }

  function updateWalletUI() {
    const logged = !!currentUser;
    const pill = $('walletPill'); if (pill) pill.classList.toggle('logged', logged);
    const balance = Number(walletBalance || 0).toFixed(2);
    if ($('walletBalance')) $('walletBalance').textContent = balance;
    if ($('walletModalBalance')) $('walletModalBalance').textContent = balance;
    if ($('checkoutWalletBalance')) $('checkoutWalletBalance').textContent = balance;
    const list = $('walletTransactions');
    if (list) list.innerHTML = walletTransactions.length ? walletTransactions.map(tx => `<div class="wallet-tx"><span>${esc(tx.description || 'Wallet transaction')}<small style="display:block;color:var(--muted)">${new Date(tx.created_at).toLocaleString(currentLang === 'th' ? 'th-TH' : 'en-US')}</small></span><b class="${Number(tx.amount)>=0?'credit':'debit'}">${Number(tx.amount)>=0?'+':'-'}฿${Math.abs(Number(tx.amount)).toFixed(2)}</b></div>`).join('') : '<div class="empty-state">ยังไม่มีรายการ</div>';
  }

  function openWalletModal() {
    if (!currentUser) return openAuthModal();
    const modal = $('walletModal');
    if (!modal) { console.error('Wallet modal not found'); return; }
    modal.classList.add('active');
    document.body.style.overflow = 'hidden';
    updateWalletUI();
    refreshWallet().catch(() => {});
  }
  function startWalletTopup() {
    const amount = Number($('walletTopupAmount')?.value || 0);
    if (!Number.isFinite(amount) || amount < 1) return showToast('กรุณาระบุจำนวนเงินที่ถูกต้อง','warn');
    walletTopupAmount = Math.round(amount * 100) / 100;
    $('walletTopupArea').style.display = 'block'; $('walletQrAmount').textContent = walletTopupAmount.toFixed(2); $('walletTopupStatus').className='status-box'; $('walletTopupStatus').textContent = `ยอดเติมเงิน: ฿${walletTopupAmount.toFixed(2)} — พร้อมสแกน PromptPay`; window.scrollTo?.({top: $('walletTopupArea').getBoundingClientRect().top + window.scrollY - 120, behavior:'smooth'});
  }
  function handleWalletSlip(input) { const file=input.files?.[0]; if(!file) return; if(!['image/jpeg','image/png','image/webp'].includes(file.type)) return showToast('กรุณาเลือกไฟล์ JPG, PNG หรือ WebP','error'); if(file.size > 8*1024*1024) return showToast('ไฟล์สลิปต้องไม่เกิน 8 MB','error'); walletTopupSlip=file; $('walletVerifyBtn').disabled=false; $('walletTopupStatus').textContent='เลือกสลิปแล้ว'; }
  async function verifyWalletTopup() {
    if (!walletTopupSlip || !walletTopupAmount) return; const session=await ensureSession(); if(!session) return; const btn=$('walletVerifyBtn'); btn.disabled=true; btn.textContent='กำลังตรวจสอบ...';
    const fd=new FormData(); fd.append('slip',walletTopupSlip); fd.append('amount',String(walletTopupAmount));
    try { const res=await fetch('/api/wallet/topup',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`},body:fd}); const data=await res.json(); if(!res.ok||!data.success) throw new Error(data.message||'เติมเงินไม่สำเร็จ'); walletBalance=Number(data.balance||0); updateWalletUI(); $('walletTopupStatus').className='status-box success'; $('walletTopupStatus').textContent='เติมเงินสำเร็จ — ยอดเงินอัปเดตแล้ว'; showToast(t('wallet_topup_success')); $('walletTopupArea').style.display='none'; $('walletSlipFile').value=''; walletTopupSlip=null; walletTopupAmount=0; $('walletTopupAmount').value=''; renderPaymentSummary(); } catch(e) { $('walletTopupStatus').textContent=e.message; showToast(e.message,'error'); } finally { btn.disabled=false; btn.textContent='ยืนยันการเติมเงิน'; }
  }

  function selectPaymentMethod(method) {
    paymentMethod = method;
    $('payWalletOption')?.classList.toggle('active', method==='wallet'); $('payPromptOption')?.classList.toggle('active', method==='promptpay');
    $('promptPaySection').style.display = method==='promptpay' ? 'block' : 'none';
    $('walletCheckoutBox').style.display = method==='wallet' ? 'block' : 'none';
    $('verifyBtn').disabled = method==='promptpay' ? !uploadedSlip : false;
    $('verifyBtn').textContent = method==='wallet' ? '💳 ชำระด้วย Wallet' : t('btn_confirm_pay');
  }

  function saveDiscovery() {
    localStorage.setItem('mc_favorites', JSON.stringify(favorites.slice(0, 60)));
    localStorage.setItem('mc_recent', JSON.stringify(recentProducts.slice(0, 12)));
  }

  function isFavorite(id) { return favorites.some(v => String(v) === String(id)); }

  function toggleFavorite(id) {
    const key = String(id);
    favorites = isFavorite(key) ? favorites.filter(v => String(v) !== key) : [key, ...favorites.filter(v => String(v) !== key)];
    saveDiscovery();
    renderDiscoveryPanels();
    renderProductCards();
    showToast(isFavorite(key) ? (currentLang === 'th' ? 'เพิ่มในรายการโปรดแล้ว' : 'Added to favorites') : (currentLang === 'th' ? 'นำออกจากรายการโปรดแล้ว' : 'Removed from favorites'));
  }

  function rememberRecent(product) {
    const compact = { id: product.id, name: product.name, price: product.price, thumbnail_url: product.thumbnail_url, category: product.category };
    recentProducts = [compact, ...recentProducts.filter(p => String(p.id) !== String(product.id))].slice(0, 12);
    saveDiscovery();
    renderDiscoveryPanels();
  }

  function findLoadedProduct(id) {
    return allProducts.find(p => String(p.id) === String(id)) || recentProducts.find(p => String(p.id) === String(id));
  }

  function miniProductMarkup(p) {
    const name = esc(p.name || 'Minecraft Addon');
    const price = Number(p.price) || 0;
    const label = price === 0 ? (currentLang === 'th' ? 'ฟรี' : 'Free') : `฿${price.toFixed(2)}`;
    return `<article class="mini-product" data-discovery-id="${esc(p.id)}" tabindex="0" role="button">
      ${p.thumbnail_url ? `<img src="${esc(p.thumbnail_url)}" alt="" loading="lazy" decoding="async" width="54" height="54">` : `<span class="mini-fallback">📦</span>`}
      <div><b>${name}</b><small>${label}</small></div>
    </article>`;
  }

  function renderDiscoveryPanels() {
    const favPanel = $('favoritesPanel'), recentPanel = $('recentPanel');
    const favGrid = $('favoritesGrid'), recentGrid = $('recentGrid');
    if (!favPanel || !recentPanel) return;
    const favProducts = favorites.map(findLoadedProduct).filter(Boolean).slice(0, 4);
    const recent = recentProducts.filter(p => String(p.id) !== String((window._detailProductId || ''))).slice(0, 4);
    favPanel.hidden = !favProducts.length;
    recentPanel.hidden = !recent.length;
    if (favGrid) favGrid.innerHTML = favProducts.map(miniProductMarkup).join('');
    if (recentGrid) recentGrid.innerHTML = recent.map(miniProductMarkup).join('');
    const bind = (root) => {
      root?.querySelectorAll('.mini-product').forEach(el => {
        const open = () => { const p = findLoadedProduct(el.dataset.discoveryId); if (p) openProductDetail(p); };
        el.addEventListener('click', open);
        el.addEventListener('keydown', e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open(); } });
      });
    };
    bind(favGrid); bind(recentGrid);
  }

  function setupProductGridEvents() {
    const grid = $('productsGrid');
    if (!grid || grid.dataset.bound === '1') return;
    grid.dataset.bound = '1';

    grid.addEventListener('click', e => {
      const card = e.target.closest('.card');
      if (!card) return;

      const fav = e.target.closest('.fav-btn');
      if (fav) { e.stopPropagation(); toggleFavorite(fav.dataset.productId); return; }

      const btn = e.target.closest('.add-btn');
      if (btn) {
        e.stopPropagation();
        const productId = btn.dataset.productId;
        const productName = btn.dataset.productName;
        const productPrice = Number(btn.dataset.productPrice) || 0;
        const productThumb = btn.dataset.productThumb;
        const ownedNow = btn.dataset.owned === 'true';
        const freeNow = btn.dataset.free === 'true';

        if (ownedNow) {
          showToast(t('msg_already_owned'), 'warn');
          switchView('profile');
        } else if (freeNow) {
          claimFree({ id: productId, name: productName, price: 0, thumbnail_url: productThumb });
        } else {
          addToCart(productId, productName, productPrice, productThumb);
        }
        return;
      }

      const product = allProducts.find(p => String(p.id) === String(card.dataset.productId));
      if (product) openProductDetail(product);
    });
  }

  function showStore() {
    document.getElementById('introView').classList.remove('active');
    document.getElementById('storeView').classList.add('active');
    document.querySelector('nav [data-view="store"]').classList.add('active');
    setupProductGridEvents();
    loadStoreProducts();
    window.scrollTo(0, 0);
  }

  function scrollToSection(id) {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  }

  function animateStats() {
    document.querySelectorAll('.stat-value').forEach(stat => {
      const target = parseInt(stat.dataset.target);
      const duration = 2000;
      const step = target / (duration / 16);
      let current = 0;
      const timer = setInterval(() => {
        current += step;
        if (current >= target) {
          stat.textContent = target >= 1000 ? (target/1000).toFixed(0) + 'k+' : target + '+';
          clearInterval(timer);
        } else {
          stat.textContent = Math.floor(current);
        }
      }, 16);
    });
  }

  async function loadFeaturedPreview() {
    try {
      const res = await fetch('/api/products?limit=3&sort=new', { cache: 'default' });
      if (!res.ok) throw new Error('API not available');
      const payload = await res.json();
      const products = Array.isArray(payload) ? payload : (payload.items || []);
      const featured = products.slice(0, 3);
      const grid = $('featuredPreview');
      grid.innerHTML = featured.map(p => `
        <div class="card reveal" style="cursor:default">
          <div class="thumb">
            ${p.thumbnail_url ? `<img src="${p.thumbnail_url}" alt="${esc(p.name)}" loading="lazy">` : `<span class="fallback">📦</span>`}
            <div class="cat-tag">${esc((currentLang === 'th' ? CAT_LABELS : CAT_LABELS_EN)[normCat(p.category)] || normCat(p.category))}</div>
          </div>
          <div class="card-body">
            <h3>${esc(p.name)}</h3>
            <p class="creator">${esc(p.description || (currentLang === 'th' ? 'ไม่มีคำอธิบาย' : 'No description'))}</p>
            <div class="card-foot">
              <span class="price">${parseFloat(p.price) === 0 ? (currentLang === 'th' ? 'ฟรี' : 'Free') : `฿${parseFloat(p.price).toFixed(2)}`}</span>
            </div>
          </div>
        </div>
      `).join('');
      observeReveals(grid);
      wireThumb(grid);
    } catch (err) {
      console.error('Failed to load featured:', err);
      $('featuredPreview').innerHTML = `<div class="empty-state"><p>${currentLang === 'th' ? 'ไม่สามารถโหลดข้อมูลตัวอย่างได้' : 'Failed to load preview data'}</p></div>`;
    }
  }

  function ytId(url){ const m = String(url).match(/(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/embed\/)([a-zA-Z0-9_-]{11})/); return m ? m[1] : ''; }

  function renderPendingMedia() {
    const grid = $('mediaGrid');
    let html = '';
    pendingPreviews.forEach((f, i) => {
      html += `<div class="media-item"><img src="${URL.createObjectURL(f)}" alt="preview"><button class="media-del" data-type="p" data-idx="${i}">✕</button></div>`;
    });
    pendingYouTube.forEach((u, i) => {
      html += `<div class="media-item"><img src="https://img.youtube.com/vi/${ytId(u)}/mqdefault.jpg" alt="video"><div class="g-play">▶</div><button class="media-del" data-type="y" data-idx="${i}">✕</button></div>`;
    });
    grid.innerHTML = html || `<p style="color:var(--muted);font-size:.8rem">${currentLang === 'th' ? 'ยังไม่มีภาพตัวอย่าง — เพิ่มได้ก่อนบันทึก' : 'No preview images yet — add before saving'}</p>`;
    grid.querySelectorAll('.media-del').forEach(b => b.addEventListener('click', () => {
      if (b.dataset.type === 'p') pendingPreviews.splice(+b.dataset.idx, 1);
      else pendingYouTube.splice(+b.dataset.idx, 1);
      renderPendingMedia();
    }));
  }

  async function uploadPreviewsNow(productId, files, ytUrls) {
    const session = await ensureSession();
    if (!session) return false;
    const fd = new FormData();
    if (files) for (const f of files) fd.append('previews', f);
    if (ytUrls && ytUrls.length) fd.append('youtube_urls', JSON.stringify(ytUrls));
    try {
      const res = await fetch(`/api/creator/products/${productId}/media`, {
        method: 'POST', headers: { 'Authorization': `Bearer ${session.access_token}` }, body: fd
      });
      const data = await res.json();
      if (data.success) return true;
      showToast(data.message || (currentLang === 'th' ? 'อัปโหลดตัวอย่างไม่สำเร็จ' : 'Failed to upload previews'), 'error');
    } catch { showToast(currentLang === 'th' ? 'อัปโหลดตัวอย่างไม่สำเร็จ' : 'Failed to upload previews', 'error'); }
    return false;
  }

  const $ = id => document.getElementById(id);

  function formatPrice(value) {
    if (!value || value === '') return '';
    const num = parseFloat(value);
    if (isNaN(num)) return '';
    return num.toFixed(2);
  }

  function formatPriceField(value) {
    if (value === '' || value === null || value === undefined) return '0.00';
    const num = parseFloat(value);
    if (isNaN(num)) return '0.00';
    return num.toFixed(2);
  }

  const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));

  function formatDesc(text) {
    const lines = String(text ?? '').split(/\r?\n/);
    let html = '', inList = false;
    const close = () => { if (inList) { html += '</ul>'; inList = false; } };
    for (const raw of lines) {
      const line = raw.trim();
      const bullet = line.match(/^[-*]\s+(.*)$/);
      if (bullet) {
        if (!inList) { html += '<ul class="desc-list">'; inList = true; }
        html += `<li>${esc(bullet[1])}</li>`;
      } else if (line === '') { close(); }
      else { close(); html += `<p>${esc(line)}</p>`; }
    }
    close();
    return html || `<p>${currentLang === 'th' ? 'ไม่มีคำอธิบาย' : 'No description'}</p>`;
  }

  let lastToastKey = '';
  let lastToastAt = 0;
  function showToast(msg, type = 'success') {
    const key = `${type}:${msg}`;
    const now = Date.now();
    if (key === lastToastKey && now - lastToastAt < 700) return;
    lastToastKey = key; lastToastAt = now;
    const icon = t(`toast_${type}`);
    const tDiv = document.createElement('div');
    tDiv.className = `toast ${type}`;
    tDiv.innerHTML = `<span>${icon}</span> ${esc(msg)}`;
    $('toastContainer').appendChild(tDiv);
    setTimeout(() => tDiv.remove(), 2800);
  }

  const io = 'IntersectionObserver' in window ? new IntersectionObserver(entries => {
    entries.forEach(en => { 
      if (en.isIntersecting) { 
        en.target.classList.add('visible'); 
        io.unobserve(en.target);
        if (en.target.querySelector('.stat-value')) animateStats();
      }
    });
  }, { threshold: .1, rootMargin: '0px 0px -30px 0px' }) : null;
  
  function observeReveals(root) { 
    (root || document).querySelectorAll('.reveal:not(.visible)').forEach(el => { 
      if (io) io.observe(el); else el.classList.add('visible'); 
    }); 
  }

  window.addEventListener('scroll', () => {
    const l = $('landing');
    if (!l || !$('storeView').classList.contains('active')) return;
    const p = Math.min(window.scrollY / (window.innerHeight * 0.9), 1);
    l.style.opacity = String(1 - p);
    l.style.visibility = p >= 1 ? 'hidden' : 'visible';
  }, { passive: true });

  function toggleMenu(e) { e.stopPropagation(); const o = $('logoMenu').classList.contains('active'); closeMenu(); if (!o) { $('logoMenu').classList.add('active'); $('logoBtn').classList.add('open'); } }
  function closeMenu() { $('logoMenu').classList.remove('active'); $('logoBtn').classList.remove('open'); }
  document.addEventListener('click', e => { if (!e.target.closest('.menu-wrap')) closeMenu(); });

  function switchView(name, btn) {
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    $(name + 'View').classList.add('active');
    document.querySelectorAll('nav button').forEach(b => b.classList.remove('active'));
    (btn || document.querySelector(`nav [data-view="${name}"]`))?.classList.add('active');
    if (name === 'store') loadStoreProducts();
    if (name === 'dashboard') { loadCreatorProducts(); loadCreatorStats(); }
    if (name === 'profile') loadUserLibrary();
    if (name === 'account') loadProfile();
    observeReveals($(name + 'View'));
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function isCreator() {
    if (!currentUser) return false;
    if (currentUser.user_metadata?.role === 'creator') return true;
    return Object.keys(window._creatorProducts || {}).length > 0;
  }
  function pickRole(r) {
    selectedRole = r;
    document.querySelectorAll('.role-opt').forEach(b => b.classList.toggle('active', b.dataset.role === r));
  }
  async function ensureSession() {
  // Get current session
  const { data: { session } } = await supabaseClient.auth.getSession();
  
  // If session exists, return it immediately without any refresh logic
  if (session?.user) {
    currentUser = session.user;
    updateAuthUI();
    return session;
  }
  
  // Only try to refresh if there's no session at all
  try {
    const { data: refreshData, error: refreshError } = await supabaseClient.auth.refreshSession();
    if (!refreshError && refreshData?.session) {
      currentUser = refreshData.session.user;
      updateAuthUI();
      return refreshData.session;
    }
  } catch (e) {
    console.error('Refresh failed:', e);
  }
  
  // Only show error if truly no session
  showToast(t('msg_session_expired'), 'error');
  openAuthModal();
  return null;
}
  async function becomeCreator() {
    try {
      const session = await ensureSession();
      if (!session) return;
      const { error } = await supabaseClient.auth.updateUser({ data: { role: 'creator' } });
      if (error) { showToast(error.message, 'error'); return; }
      currentUser = session.user;
      updateAuthUI(); loadProfile();
      showToast(t('msg_creator_mode'));
      switchView('dashboard');
    } catch (err) {
      console.error('becomeCreator error:', err);
      showToast(currentLang === 'th' ? 'เกิดข้อผิดพลาด กรุณาลองใหม่' : 'An error occurred, please try again', 'error');
    }
  }

  function loadProfile() {
    if (!currentUser) return;
    const m = currentUser.user_metadata || {};
    const creator = isCreator();
    $('profileCard').innerHTML = `
      <div class="p-head">
        <div class="p-avatar">${esc((m.username || currentUser.email || 'U').charAt(0).toUpperCase())}</div>
        <div>
          <h3>${esc(m.username || currentUser.email.split('@')[0])}</h3>
          <span class="role-badge ${creator ? 'creator' : 'member'}">${creator ? (currentLang === 'th' ? '🛠️ ผู้สร้าง (Creator)' : '🛠️ Creator') : (currentLang === 'th' ? '👤 สมาชิก (Member)' : '👤 Member')}</span>
        </div>
      </div>
      <div class="p-rows">
        <div class="p-row"><span>${currentLang === 'th' ? 'อีเมล' : 'Email'}</span><b>${esc(currentUser.email)}</b></div>
        <div class="p-row"><span>${currentLang === 'th' ? 'เบอร์โทร' : 'Phone'}</span><b>${esc(m.phone || (currentLang === 'th' ? 'ยังไม่ระบุ' : 'Not specified'))}</b></div>
        <div class="p-row"><span>Minecraft IGN</span><b>${esc(m.minecraft_ign || '-')}</b></div>
        <div class="p-row"><span>${currentLang === 'th' ? 'ข้อตกลงการใช้งาน' : 'Terms of Service'}</span><b class="ok">✓ ${currentLang === 'th' ? 'ยอมรับแล้ว' : 'Accepted'}</b></div>
        <div class="p-row"><span>${currentLang === 'th' ? 'สมัครเมื่อ' : 'Joined'}</span><b>${new Date(currentUser.created_at).toLocaleDateString(currentLang === 'th' ? 'th-TH' : 'en-US')}</b></div>
      </div>
      <div class="detail-actions">
        <button class="btn btn-ghost" onclick="openEditProfile()">✏️ ${currentLang === 'th' ? 'แก้ไขโปรไฟล์' : 'Edit Profile'}</button>
        <button class="btn btn-danger" onclick="supabaseClient.auth.signOut()">🚪 ${currentLang === 'th' ? 'ออกจากระบบ' : 'Logout'}</button>
      </div>`;
    $('roleSection').innerHTML = creator
      ? `<div class="upgrade-card"><h3>🛠️ ${currentLang === 'th' ? 'โหมดผู้สร้างเปิดใช้งาน' : 'Creator Mode Active'}</h3><p>${currentLang === 'th' ? 'คุณสามารถอัปโหลดและขายแอดออนได้ในสตูดิโอ' : 'You can upload and sell addons in the studio.'}</p><button class="btn btn-primary btn-sm" onclick="switchView('dashboard')">${currentLang === 'th' ? 'ไปที่สตูดิโอ →' : 'Go to Studio →'}</button></div>`
      : `<div class="upgrade-card"><h3>${currentLang === 'th' ? 'อยากขายแอดออนไหม?' : 'Want to sell addons?'}</h3><p>${currentLang === 'th' ? 'อัปเกรดบัญชีเป็นผู้สร้างเพื่ออัปโหลดและขายแอดออนของคุณเอง' : 'Upgrade to a creator account to upload and sell your own addons.'}</p><button class="btn btn-primary btn-sm" onclick="becomeCreator()">🛠️ ${currentLang === 'th' ? 'อัปเกรดเป็นผู้สร้าง' : 'Upgrade to Creator'}</button></div>`;
  }
  function openEditProfile() {
    const m = currentUser?.user_metadata || {};
    $('epUsername').value = m.username || '';
    $('epIgn').value = m.minecraft_ign || '';
    $('epPhone').value = m.phone || '';
    $('editProfileModal').classList.add('active'); document.body.style.overflow = 'hidden';
  }
  async function saveProfile() {
    try {
      const username = $('epUsername').value.trim();
      if (!username) { showToast(t('msg_username_req'), 'error'); return; }
      const phone = $('epPhone').value.trim();
      if (phone && !/^0\d{8,9}$/.test(phone)) { showToast(t('msg_phone_invalid'), 'error'); return; }
      const session = await ensureSession();
      if (!session) return;
      const { error } = await supabaseClient.auth.updateUser({ data: { username, minecraft_ign: $('epIgn').value.trim() || 'Steve', phone } });
      if (error) { showToast(error.message, 'error'); return; }
      currentUser = session.user;
      closeModal('editProfileModal'); updateAuthUI(); loadProfile();
      showToast(t('msg_profile_saved'));
    } catch (err) {
      console.error('saveProfile error:', err);
      showToast(currentLang === 'th' ? 'เกิดข้อผิดพลาด กรุณาลองใหม่' : 'An error occurred, please try again', 'error');
    }
  }
  function openTermsModal() { $('termsModal').classList.add('active'); document.body.style.overflow = 'hidden'; }

  function buildChips() {
    const labels = currentLang === 'th' ? CAT_LABELS : CAT_LABELS_EN;
    $('catChips').innerHTML = CATS.map(c => `<button class="chip${c === currentCategory ? ' active' : ''}" data-cat="${c}">${c === 'All' ? '✨ ' : ''}${labels[c] || c}</button>`).join('');
    $('catChips').querySelectorAll('.chip').forEach(b => b.addEventListener('click', () => {
      currentCategory = b.dataset.cat;
      $('catChips').querySelectorAll('.chip').forEach(x => x.classList.toggle('active', x === b));
      loadStorePage({ reset: true });
    }));
  }

  function updateSearchState() {
    const hasText = $('searchInput').value.trim().length > 0;
    document.querySelector('.search').classList.toggle('has-text', hasText);
  }
  function clearSearch() { $('searchInput').value = ''; updateSearchState(); loadStorePage({ reset: true }); $('searchInput').focus(); }

  function getStoreQueryParams() {
    const params = new URLSearchParams();
    const q = $('searchInput')?.value.trim() || '';
    if (q) params.set('q', q);
    if (currentCategory !== 'All') params.set('category', currentCategory);
    params.set('sort', currentSort);
    params.set('limit', String(STORE_PAGE_SIZE));
    return params;
  }

  function setProductsPager(loading = false) {
    const button = $('loadMoreProducts');
    const status = $('productsPageStatus');
    const pager = $('productsPager');
    if (!button || !status || !pager) return;
    pager.classList.toggle('is-loading', loading);
    button.hidden = loading || !storeHasMore;
    button.disabled = loading;
    button.textContent = loading
      ? (currentLang === 'th' ? 'กำลังโหลด…' : 'Loading…')
      : (currentLang === 'th' ? 'โหลดเพิ่ม' : 'Load more');
    status.textContent = !loading && allProducts.length
      ? `${allProducts.length}${storeHasMore ? '+' : ''} ${currentLang === 'th' ? 'รายการ' : 'items'}`
      : '';
  }

  function normalizeProduct(p) {
    return { ...p, _searchText: ((p.name || '') + ' ' + (p.description || '')).toLowerCase() };
  }

  function renderProductCards(list = allProducts) {
    const grid = $('productsGrid');
    if (!grid) return;

    if (!list.length) {
      grid.innerHTML = `<div class="empty-state"><div class="icon">📦</div><h3>${currentLang === 'th' ? 'ไม่พบแอดออน' : 'No addons found'}</h3><p>${currentLang === 'th' ? 'ลองคำค้นหาอื่น หรือเปลี่ยนหมวดหมู่ดูนะ' : 'Try a different search term or category.'}</p></div>`;
      const countEl = $('productsCount');
      if (countEl) countEl.textContent = currentLang === 'th' ? 'ไม่พบรายการ' : 'No results';
      setProductsPager(false);
      return;
    }

    const labels = currentLang === 'th' ? CAT_LABELS : CAT_LABELS_EN;
    const fragment = document.createDocumentFragment();

    for (const p of list) {
      const owned = isOwned(p.id);
      const price = Number(p.price) || 0;
      const free = price === 0;
      const card = document.createElement('div');
      card.className = 'card';
      card.dataset.productId = p.id;
      card.innerHTML = `
        <button class="fav-btn ${isFavorite(p.id) ? 'is-fav' : ''}" data-product-id="${esc(p.id)}" aria-label="${isFavorite(p.id) ? (currentLang === 'th' ? 'นำออกจากรายการโปรด' : 'Remove from favorites') : (currentLang === 'th' ? 'เพิ่มในรายการโปรด' : 'Add to favorites')}" aria-pressed="${isFavorite(p.id)}">${isFavorite(p.id) ? '♥' : '♡'}</button>
        <div class="thumb">${p.thumbnail_url ? `<img src="${esc(p.thumbnail_url)}" alt="${esc(p.name)}" loading="lazy" decoding="async" width="140" height="130">` : `<span class="fallback">📦</span>`}</div>
        <div class="card-body">
          <div>
            <div class="title-row"><h3>${esc(p.name)}</h3><span class="detail-cat">${esc(labels[normCat(p.category)] || normCat(p.category))}</span></div>
            <p class="creator">${esc(p.description || (currentLang === 'th' ? 'ไม่มีคำอธิบาย' : 'No description'))}</p>
          </div>
          <div class="card-foot">
            <span class="price">${free ? (currentLang === 'th' ? '🎁 ฟรี' : '🎁 Free') : `฿${price.toFixed(2)}`}</span>
            <button class="btn ${owned ? 'btn-ghost' : 'btn-primary'} btn-sm add-btn"
              data-product-id="${esc(p.id)}" data-product-name="${esc(p.name)}"
              data-product-price="${price}" data-product-thumb="${esc(p.thumbnail_url || '')}"
              data-owned="${owned}" data-free="${free}">
              ${owned ? (currentLang === 'th' ? '✓ มีแล้ว' : '✓ Owned') : (free ? (currentLang === 'th' ? 'รับทันที' : 'Claim') : (currentLang === 'th' ? 'เพิ่มลงตะกร้า +' : 'Add to Cart +'))}
            </button>
          </div>
        </div>`;
      fragment.appendChild(card);
    }

    grid.replaceChildren(fragment);
    wireThumb(grid);
    renderDiscoveryPanels();
    const countEl = $('productsCount');
    if (countEl) countEl.textContent = `${list.length} ${currentLang === 'th' ? 'รายการที่โหลด' : 'loaded'}`;
    setProductsPager(false);
  }

  const storeResponseCache = new Map();
  const STORE_CACHE_TTL = 8000;

  function storeCacheKey(params) { return params.toString(); }
  function invalidateStoreCache() { storeResponseCache.clear(); }

  async function loadStorePage({ reset = false, silent = false } = {}) {
    if (storePageLoading && !reset) return;
    if (reset && storeAbortController) storeAbortController.abort();

    const requestId = ++storeRequestId;
    if (reset) {
      storeNextOffset = 0;
      storeHasMore = false;
      allProducts = [];
      if (!silent) $('productsGrid').innerHTML = Array.from({length: 8}, () => '<div class="product-skeleton"><div class="sk-media"></div><div class="sk-body"><div class="sk-line"></div><div class="sk-line short"></div><div class="sk-line button"></div></div></div>').join('');
    }

    storePageLoading = true;
    setProductsPager(true);
    const controller = new AbortController();
    storeAbortController = controller;

    try {
      const params = getStoreQueryParams();
      if (!reset) params.set('offset', String(storeNextOffset));

      const cacheKey = storeCacheKey(params);
      const cached = storeResponseCache.get(cacheKey);
      let payload = cached && (Date.now() - cached.time) < STORE_CACHE_TTL ? cached.payload : null;

      if (payload) {
        if (requestId !== storeRequestId) return;
      } else {
        const res = await fetch(`/api/products?${params.toString()}`, {
          headers: { 'Accept': 'application/json' },
          cache: 'default',
          signal: controller.signal
        });
        if (!res.ok) throw new Error(`API Error ${res.status}`);
        payload = await res.json();
        storeResponseCache.set(cacheKey, { time: Date.now(), payload });
      }
      if (requestId !== storeRequestId) return;

      const page = Array.isArray(payload)
        ? { items: payload, nextOffset: null, hasMore: false }
        : payload;
      const items = Array.isArray(page.items) ? page.items.map(normalizeProduct) : [];

      if (reset) {
        allProducts = items;
      } else {
        const existing = new Set(allProducts.map(p => p.id));
        for (const item of items) if (!existing.has(item.id)) allProducts.push(item);
      }

      storeNextOffset = page.nextOffset ?? 0;
      storeHasMore = Boolean(page.hasMore);
      renderProductCards();
      if (reset && currentUser) {
        // Never make the Marketplace wait on the authenticated library request.
        refreshOwnershipState({ refreshLibrary: false }).catch(() => {});
      }
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.error('Store load failed:', err);
      if (reset) {
        $('productsGrid').innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>${currentLang === 'th' ? 'โหลดไม่สำเร็จ' : 'Load Failed'}</h3><p>${currentLang === 'th' ? 'ดึงข้อมูลสินค้าไม่สำเร็จ ลองใหม่อีกครั้ง' : 'Failed to fetch products. Try again.'}</p>`;
      }
    } finally {
      if (requestId === storeRequestId) {
        storePageLoading = false;
        setProductsPager(false);
      }
    }
  }

  async function loadStoreProducts() {
    return loadStorePage({ reset: true });
  }

  async function loadMoreProducts() {
    if (!storeHasMore || storePageLoading) return;
    return loadStorePage({ reset: false });
  }

  function setSort(v) {
    currentSort = v;
    loadStorePage({ reset: true });
  }

  async function refreshStoreProducts() {
    return loadStorePage({ reset: true, silent: true });
  }

  async function getUserPurchases(force = false) {
    if (!force && _userPurchases !== null) return _userPurchases;
    if (!currentUser) return [];
    try {
      const session = (await supabaseClient.auth.getSession()).data.session;
      if (!session) return [];
      const res = await fetch('/api/user/library', {
        headers: { 'Authorization': `Bearer ${session.access_token}` },
        cache: 'no-store'
      });
      if (!res.ok) return [];
      const purchases = await res.json();
      if (!Array.isArray(purchases)) return [];
      _userPurchases = purchases.map(p => p.products?.id || p.product_id).filter(Boolean);
      return _userPurchases;
    } catch { return []; }
  }

  let ownershipRefreshPromise = null;

  async function refreshOwnershipState({ refreshLibrary = false } = {}) {
    if (!currentUser) {
      _userPurchases = [];
      applyFilters();
      return [];
    }
    if (ownershipRefreshPromise) return ownershipRefreshPromise;
    ownershipRefreshPromise = (async () => {
      try {
        _userPurchases = null;
        const purchases = await getUserPurchases(true);
        // Re-render Marketplace immediately after ownership is known.
        applyFilters();
        if (refreshLibrary) loadUserLibrary({ silent: true }).catch(() => {});
        return purchases;
      } finally {
        ownershipRefreshPromise = null;
      }
    })();
    return ownershipRefreshPromise;
  }

  function markProductsOwned(ids) {
    const ownedIds = ids.map(String);
    _userPurchases = Array.from(new Set([...(Array.isArray(_userPurchases) ? _userPurchases : []), ...ownedIds]));
    applyFilters();
  }

  function isOwned(id) { return Array.isArray(_userPurchases) && _userPurchases.some(v => String(v) === String(id)); }

  let filterTimer = 0;
  let filterFrame = 0;

  function queueFilter() {
    updateSearchState();
    clearTimeout(filterTimer);
    filterTimer = setTimeout(() => {
      cancelAnimationFrame(filterFrame);
      filterFrame = requestAnimationFrame(() => loadStorePage({ reset: true }));
    }, 120);
  }

  function applyFilters() {
    // Search/category/sort are server-side. This local path only re-renders
    // the already-loaded page after realtime or ownership changes.
    renderProductCards();
  }

  async function openProductDetail(p) {
    window._detailProductId = p.id;
    rememberRecent(p);
    galleryItems = []; galleryIdx = 0;
    if (p.thumbnail_url) galleryItems.push({ url: p.thumbnail_url, type: 'image' });
    try {
      const res = await fetch(`/api/products/${p.id}/media`);
      if(res.ok) {
        const media = await res.json();
        media.forEach(m => galleryItems.push({ url: m.media_url, type: m.media_type }));
      }
    } catch {}
    renderGallery();

    const owned = isOwned(p.id);
    const free = parseFloat(p.price) === 0;
    const labels = currentLang === 'th' ? CAT_LABELS : CAT_LABELS_EN;
    const created = p.created_at ? new Date(p.created_at).toLocaleDateString(currentLang === 'th' ? 'th-TH' : 'en-US', { year:'numeric', month:'short', day:'numeric' }) : '—';
    $('detailBody').innerHTML = `
      <div class="detail-kicker"><span class="detail-cat">${esc(labels[normCat(p.category)] || normCat(p.category))}</span>${owned ? `<span class="owned-tag">✓ ${currentLang === 'th' ? 'มีแล้ว' : 'Owned'}</span>` : ''}</div>
      <h2 class="detail-title">${esc(p.name)}</h2>
      <p class="detail-lead">${esc(p.description || (currentLang === 'th' ? 'ไม่มีคำอธิบายสำหรับสินค้านี้' : 'No description available for this product.'))}</p>
      <div class="detail-meta">
        <span class="detail-price">${free ? (currentLang === 'th' ? '🎁 ฟรี' : '🎁 Free') : `฿${parseFloat(p.price).toFixed(2)}`}</span>
        <span class="detail-cat">${esc(labels[normCat(p.category)] || normCat(p.category))}</span>
        ${owned ? `<span class="owned-tag">✓ ${currentLang === 'th' ? 'มีแล้ว' : 'Owned'}</span>` : ''}
      </div>
      <div class="detail-actions">
        ${owned
          ? `<button class="btn btn-primary" data-action="download" data-product-id="${p.id}" data-product-name="${esc(p.name)}">⬇️ ${currentLang === 'th' ? 'ดาวน์โหลด' : 'Download'}</button>
             <button class="btn btn-ghost" onclick="closeModal('detailModal');switchView('profile')">📚 ${currentLang === 'th' ? 'คลังของฉัน' : 'My Library'}</button>`
          : (free
            ? `<button class="btn btn-primary" id="claimBtn" data-product-id="${p.id}" data-product-name="${esc(p.name)}" data-product-price="0" data-product-thumb="${p.thumbnail_url || ''}">🎁 ${currentLang === 'th' ? 'รับทันที' : 'Claim Now'}</button>`
            : `<button class="btn btn-primary" id="addToCartBtn" data-product-id="${p.id}" data-product-name="${esc(p.name)}" data-product-price="${parseFloat(p.price)}" data-product-thumb="${p.thumbnail_url || ''}"> ${currentLang === 'th' ? 'เพิ่มลงตะกร้า' : 'Add to Cart'}</button>`)}
      </div>
      <div class="detail-specs">
        <div class="detail-spec"><small>${currentLang === 'th' ? 'หมวดหมู่' : 'Category'}</small><strong>${esc(labels[normCat(p.category)] || normCat(p.category))}</strong></div>
        <div class="detail-spec"><small>${currentLang === 'th' ? 'อัปเดต' : 'Updated'}</small><strong>${created}</strong></div>
        <div class="detail-spec"><small>${currentLang === 'th' ? 'ราคา' : 'Price'}</small><strong>${free ? (currentLang === 'th' ? 'ฟรี' : 'Free') : `฿${parseFloat(p.price).toFixed(2)}`}</strong></div>
        <div class="detail-spec"><small>${currentLang === 'th' ? 'ไฟล์' : 'Content'}</small><strong>Minecraft Bedrock</strong></div>
      </div>
      <div class="detail-discovery">
        <h3>${currentLang === 'th' ? 'สินค้าใกล้เคียง' : 'Related products'}</h3>
        <div class="related-grid" id="relatedGrid">${allProducts.filter(x => String(x.id) !== String(p.id) && normCat(x.category) === normCat(p.category)).slice(0, 3).map(x => miniProductMarkup(x)).join('') || `<small style="color:var(--muted)">${currentLang === 'th' ? 'ยังไม่มีสินค้าใกล้เคียง' : 'No related products yet'}</small>`}</div>
      </div>`;
    $('detailModal').classList.add('active');
    document.body.style.overflow = 'hidden';

    $('detailBody').querySelectorAll('#relatedGrid .mini-product').forEach(el => el.addEventListener('click', () => { const rp = findLoadedProduct(el.dataset.discoveryId); if (rp) openProductDetail(rp); }));

    const downloadBtn = $('detailBody').querySelector('[data-action="download"]');
    if (downloadBtn) {
      downloadBtn.addEventListener('click', () => {
        secureDownload(downloadBtn.dataset.productId, downloadBtn.dataset.productName);
        closeModal('detailModal');
      });
    }

    const claimBtn = $('detailBody').querySelector('#claimBtn');
    if (claimBtn) {
      claimBtn.addEventListener('click', async () => {
        await claimFree({ id: claimBtn.dataset.productId, name: claimBtn.dataset.productName, price: 0, thumbnail_url: claimBtn.dataset.productThumb });
        closeModal('detailModal');
      });
    }

    const addBtn = $('detailBody').querySelector('#addToCartBtn');
    if (addBtn) {
      addBtn.addEventListener('click', () => {
        addToCart(addBtn.dataset.productId, addBtn.dataset.productName, parseFloat(addBtn.dataset.productPrice), addBtn.dataset.productThumb);
        closeModal('detailModal');
      });
    }
  }

  function renderGallery() {
    const main = $('galleryMain'), strip = $('galleryStrip');
    if (!galleryItems.length) {
      main.innerHTML = '<div class="g-empty">📦</div>';
      strip.innerHTML = '';
      strip.style.display = 'none';
      return;
    }
    const item = galleryItems[galleryIdx];
    if (item.type === 'video') {
      main.innerHTML = `<iframe src="${item.url}?autoplay=0" allowfullscreen loading="lazy"></iframe>`;
    } else {
      main.innerHTML = `<img src="${item.url}" alt="ตัวอย่าง">`;
    }
    strip.style.display = galleryItems.length > 1 ? 'flex' : 'none';
    strip.innerHTML = galleryItems.map((g, i) => `
      <div class="g-thumb${i === galleryIdx ? ' active' : ''}" data-idx="${i}">
        ${g.type === 'video'
          ? `<img src="https://img.youtube.com/vi/${g.url.split('/embed/')[1]}/mqdefault.jpg" alt="video"><div class="g-play">▶</div>`
          : `<img src="${g.url}" alt="thumb">`}
      </div>`).join('');
    strip.querySelectorAll('.g-thumb').forEach(t => t.addEventListener('click', () => { galleryIdx = parseInt(t.dataset.idx); renderGallery(); }));
    document.querySelectorAll('.gallery-nav').forEach(n => n.style.display = galleryItems.length > 1 ? 'grid' : 'none');
  }

  function galleryNav(dir) {
    if (!galleryItems.length) return;
    galleryIdx = (galleryIdx + dir + galleryItems.length) % galleryItems.length;
    renderGallery();
  }

  let touchStartX = 0;
  document.addEventListener('touchstart', e => { if (e.target.closest('.gallery')) touchStartX = e.touches[0].clientX; }, { passive: true });
  document.addEventListener('touchend', e => {
    if (!e.target.closest('.gallery')) return;
    const diff = touchStartX - e.changedTouches[0].clientX;
    if (Math.abs(diff) > 50) galleryNav(diff > 0 ? 1 : -1);
  }, { passive: true });

  function wireThumb(root) {
    (root || document).querySelectorAll('.thumb img, .c-thumb img, .m-avatar img').forEach(img => {
      const box = img.parentElement;
      const ok = () => { img.classList.add('loaded'); box.classList.add('img-loaded'); };
      const fail = () => box.classList.add('img-loaded');
      if (img.complete) { img.naturalWidth ? ok() : fail(); }
      else { img.addEventListener('load', ok, { once: true }); img.addEventListener('error', fail, { once: true }); }
    });
  }

  function saveCart() { localStorage.setItem('mc_cart', JSON.stringify(cart)); }
  function addToCart(id, name, price, thumb) {
    if (isOwned(id)) { showToast(t('msg_already_owned'), 'warn'); return false; }
    if (cart.some(i => String(i.id) === String(id))) { showToast(t('msg_in_cart'), 'warn'); return false; }
    cart.push({ id, name, price, thumb });
    saveCart();
    renderCart();
    // Adding an item must not change navigation or open the cart drawer.
    showToast(`"${name}" ${t('msg_added_cart')}`);
    return true;
  }

  async function claimFree(p) {
    if (!currentUser) { showToast(currentLang === 'th' ? 'เข้าสู่ระบบเพื่อรับฟรี' : 'Please log in to claim for free', 'warn'); openAuthModal(); return; }
    const session = await ensureSession();
    if (!session) return;
    try {
      const res = await fetch('/api/claim-free', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` },
        body: JSON.stringify({ productId: p.id })
      });
      const data = await res.json();
      if (data.success) {
        markProductsOwned([p.id]);
        loadUserLibrary({ silent: true }).catch(() => {});
        showToast(data.already ? `"${p.name}" ${currentLang === 'th' ? 'อยู่ในคลังของคุณแล้ว' : 'is already in your library'}` : `🎁 ${t('msg_claim_success')}`);
      } else showToast(data.message || t('msg_claim_failed'), 'error');
    } catch { showToast(t('msg_network_error'), 'error'); }
  }

  function removeFromCart(id) { cart = cart.filter(i => i.id !== id); saveCart(); renderCart(); }
  
  function renderCart() {
    const count = cart.length;
    const badge = $('cartCount');
    badge.style.display = count ? 'flex' : 'none';
    badge.textContent = count;
    const total = cart.reduce((s, i) => s + parseFloat(i.price), 0);
    $('cartTotal').textContent = total.toFixed(2);
    $('itemCount').textContent = count;
    
    const cartItems = $('cartItems');
    const emptyCta = $('emptyCartCta');
    const proceedBtn = $('proceedBtn');
    
    if (!count) {
      cartItems.innerHTML = '';
      emptyCta.style.display = 'block';
      proceedBtn.disabled = true;
      proceedBtn.style.opacity = '.5';
    } else {
      emptyCta.style.display = 'none';
      proceedBtn.disabled = false;
      proceedBtn.style.opacity = '1';
      cartItems.innerHTML = cart.map((i, idx) => `
        <div class="c-item" style="animation-delay:${idx * 0.05}s">
          <div class="c-thumb">${i.thumb ? `<img src="${i.thumb}" alt="${esc(i.name)}">` : '📦'}</div>
          <div class="c-info"><b>${esc(i.name)}</b><span>฿${parseFloat(i.price).toFixed(2)}</span></div>
          <button class="c-rm" data-id="${i.id}">${currentLang === 'th' ? 'ลบ' : 'Remove'}</button>
        </div>`).join('');
      $('cartItems').querySelectorAll('.c-rm').forEach(b => b.addEventListener('click', () => removeFromCart(b.dataset.id)));
      wireThumb($('cartItems'));
    }
  }

  async function goToPayment() {
    if (!cart.length) return showToast(t('msg_empty_cart'), 'warn');
    if (!currentUser) { showToast(t('msg_login_to_pay'), 'warn'); openAuthModal(); return; }
    const freeItems = cart.filter(i => Number(i.price) <= 0);
    if (freeItems.length) {
      const session = await ensureSession(); if (!session) return;
      for (const item of freeItems) {
        try { await fetch('/api/claim-free',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({productId:item.id})}); markProductsOwned([item.id]); } catch {}
      }
      cart = cart.filter(i => Number(i.price) > 0); saveCart(); renderCart();
      if (!cart.length) { showToast(t('msg_claim_success')); closeCart(); return; }
    }
    currentCheckoutStep = 2; updateCheckoutUI(); renderPaymentSummary(); refreshWallet().catch(()=>{});
    paymentMethod = walletBalance >= cart.reduce((s,i)=>s+Number(i.price||0),0) ? 'wallet' : 'promptpay';
    selectPaymentMethod(paymentMethod);
  }

  function backToItems() {
    currentCheckoutStep = 1;
    updateCheckoutUI();
  }

  function updateCheckoutUI() {
    document.querySelectorAll('.checkout-steps .step').forEach((step, idx) => {
      step.classList.remove('active', 'completed');
      if (idx + 1 === currentCheckoutStep) step.classList.add('active');
      else if (idx + 1 < currentCheckoutStep) step.classList.add('completed');
    });
    document.querySelectorAll('.checkout-panel').forEach(p => p.classList.remove('active'));
    $(`panel${getPanelName(currentCheckoutStep)}`).classList.add('active');
    document.querySelectorAll('.footer-panel').forEach(f => f.classList.remove('active'));
    $(`footer${getPanelName(currentCheckoutStep)}`).classList.add('active');
  }

  function getPanelName(step) {
    return ['Items', 'Payment', 'Success'][step - 1];
  }

  function renderPaymentSummary() {
    const summaryItems = $('summaryItems');
    const total = cart.reduce((s, i) => s + parseFloat(i.price), 0);
    summaryItems.innerHTML = cart.map(item => `
      <div class="summary-item">
        <b>${esc(item.name)}</b>
        <span>฿${parseFloat(item.price).toFixed(2)}</span>
      </div>
    `).join('');
    $('summaryTotal').textContent = total.toFixed(2);
    $('qrAmount').textContent = total.toFixed(2);
    if ($('checkoutWalletBalance')) $('checkoutWalletBalance').textContent = Number(walletBalance||0).toFixed(2);
  }

  function handleSlipUpload(input) {
    const file = input.files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      showToast(t('msg_upload_image_only'), 'error');
      return;
    }
    uploadedSlip = file;
    const reader = new FileReader();
    reader.onload = (e) => {
      $('slipImg').src = e.target.result;
      $('slipPreview').style.display = 'block';
      $('uploadArea').style.display = 'none';
      $('verifyBtn').disabled = false;
    };
    reader.readAsDataURL(file);
    showToast(t('msg_upload_success'));
  }

  function removeSlip() {
    uploadedSlip = null;
    $('slipFile').value = '';
    $('slipPreview').style.display = 'none';
    $('uploadArea').style.display = 'block';
    $('verifyBtn').disabled = true;
  }

  const uploadArea = $('uploadArea');
  if (uploadArea) {
    ['dragenter', 'dragover'].forEach(ev => uploadArea.addEventListener(ev, e => { e.preventDefault(); uploadArea.classList.add('dragover'); }));
    ['dragleave', 'drop'].forEach(ev => uploadArea.addEventListener(ev, e => { e.preventDefault(); uploadArea.classList.remove('dragover'); }));
    uploadArea.addEventListener('drop', e => {
      const file = e.dataTransfer.files[0];
      if (file) {
        const dt = new DataTransfer();
        dt.items.add(file);
        $('slipFile').files = dt.files;
        handleSlipUpload($('slipFile'));
      }
    });
  }

  function openCart() { 
    $('drawer').classList.add('open'); 
    $('overlay').classList.add('show'); 
    document.body.style.overflow = 'hidden';
    currentCheckoutStep = 1;
    updateCheckoutUI();
    renderCart();
  }
  
  function closeCart() { 
    $('drawer').classList.remove('open'); 
    $('overlay').classList.remove('show'); 
    document.body.style.overflow = ''; 
    removeSlip();
  }

  $('cartForm').addEventListener('submit', async e => {
    e.preventDefault();
    const session = await ensureSession(); if (!session) return;
    const btn=$('verifyBtn'), status=$('cartStatus');
    if (paymentMethod === 'wallet') {
      btn.disabled=true; btn.textContent='กำลังชำระ...';
      try {
        const res=await fetch('/api/wallet/pay',{method:'POST',headers:{'Content-Type':'application/json',Authorization:`Bearer ${session.access_token}`},body:JSON.stringify({productIds:cart.map(i=>i.id)})});
        const data=await res.json(); if(!res.ok||!data.success) throw new Error(data.message||t('wallet_insufficient'));
        walletBalance=Number(data.balance||0); markProductsOwned(data.purchasedIds||cart.map(i=>i.id)); cart=[]; saveCart(); renderCart(); loadUserLibrary({silent:true}).catch(()=>{}); updateWalletUI(); currentCheckoutStep=3; updateCheckoutUI(); showToast(t('wallet_paid'));
      } catch(err) { showToast(err.message||t('msg_network_error'),'error'); btn.disabled=false; btn.textContent='💳 ชำระด้วย Wallet'; }
      return;
    }
    if (!uploadedSlip) return showToast(t('msg_upload_slip_req'), 'warn');
    const fd = new FormData(); fd.append('slip', uploadedSlip); fd.append('productIds', JSON.stringify(cart.map(i => i.id)));
    btn.disabled=true; btn.textContent=t('msg_verifying'); status.className='status-box pending'; status.textContent=currentLang==='th'?'กำลังตรวจสอบสลิป...':'Verifying slip...';
    try {
      const res=await fetch('/api/verify-cart-payment',{method:'POST',headers:{Authorization:`Bearer ${session.access_token}`},body:fd}); const data=await res.json();
      if(data.success){ const purchasedIds=cart.map(i=>i.id); markProductsOwned(purchasedIds); cart=[]; saveCart(); renderCart(); loadUserLibrary({silent:true}).catch(()=>{}); currentCheckoutStep=3; updateCheckoutUI(); showToast(t('msg_verify_success')); }
      else throw new Error(data.message||t('msg_verify_failed'));
    } catch(err){ status.className='status-box error'; status.textContent=err.message||t('msg_network_error'); showToast(err.message||t('msg_network_error'),'error'); btn.disabled=false; btn.textContent=t('btn_confirm_pay'); }
  });

  function bindDropZone(zone, onFile) {
    ['dragenter', 'dragover'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.add('drag'); }));
    ['dragleave', 'drop'].forEach(ev => zone.addEventListener(ev, e => { e.preventDefault(); zone.classList.remove('drag'); }));
    zone.addEventListener('drop', e => { const f = e.dataTransfer.files[0]; if (f) onFile(f); });
  }
  function previewImage(file, imgEl, hintEl) {
    const r = new FileReader();
    r.onload = e => { imgEl.src = e.target.result; imgEl.style.display = 'block'; if (hintEl) hintEl.textContent = '✅ ' + file.name; };
    r.readAsDataURL(file);
  }
  function assignFile(input, file) { const dt = new DataTransfer(); dt.items.add(file); input.files = dt.files; input.dispatchEvent(new Event('change')); }

  bindDropZone($('dz'), f => { openProductModal(); assignFile($('pFile'), f); });
  $('dzFile').addEventListener('change', function () { if (this.files[0]) { openProductModal(); assignFile($('pFile'), this.files[0]); this.value = ''; } });

  async function loadCreatorStats() {
    const session = await ensureSession();
    if (!session) return;
    try {
      const res = await fetch('/api/creator/stats', { headers: { 'Authorization': `Bearer ${session.access_token}` } });
      const s = await res.json(); if (s.success === false) return;
      $('statRevenue').textContent = '฿' + parseFloat(s.revenue || 0).toLocaleString(undefined, { minimumFractionDigits: 2 });
      $('statDownloads').textContent = (s.downloads || 0).toLocaleString();
      $('statActive').textContent = s.active || 0;
      buildSpark($('sparkRev'), s.series); buildSpark($('sparkDl'), s.series);
      renderSalesChart(s.series || [], s.revenueSeries || []);
      renderTopProducts(s.topProducts || []);
    } catch {}
  }
  function renderSalesChart(series, revenueSeries) {
    const el = $('salesChart'); if (!el) return;
    const max = Math.max(...series, 1);
    const total = series.reduce((a,b)=>a+b,0);
    $('analyticsTotal').textContent = `${total.toLocaleString()} ${currentLang === 'th' ? 'ออเดอร์' : 'orders'}`;
    const days = Array.from({length:7}, (_,i) => { const d=new Date(); d.setHours(0,0,0,0); d.setDate(d.getDate()-(6-i)); return d; });
    el.innerHTML = series.map((v,i)=>{
      const h=Math.max(3,(v/max)*145);
      const label=days[i].toLocaleDateString(currentLang === 'th' ? 'th-TH' : 'en-US',{weekday:'short'});
      const rev=parseFloat(revenueSeries[i]||0);
      return `<div class="bar-wrap" title="${v} ${currentLang==='th'?'ออเดอร์':'orders'} • ฿${rev.toFixed(2)}"><span class="bar-value">${v||''}</span><div class="bar" style="height:${h}px"></div><span class="bar-label">${label}</span></div>`;
    }).join('');
  }
  function renderTopProducts(products) {
    const el=$('topProducts'); if(!el) return;
    if(!products.length){ el.innerHTML=`<div class="empty-state" style="padding:24px 8px"><div class="icon">📦</div><p>${currentLang==='th'?'ยังไม่มียอดขาย':'No sales yet'}</p></div>`; return; }
    el.innerHTML=products.map((p,i)=>`<div class="top-product"><div class="top-rank">#${i+1}</div><div><div class="top-name">${esc(p.name)}</div><div class="top-meta">${p.sales} ${currentLang==='th'?'รายการ':'sales'}</div></div><div class="top-revenue">฿${parseFloat(p.revenue||0).toLocaleString(undefined,{minimumFractionDigits:2,maximumFractionDigits:2})}</div></div>`).join('');
  }
  function buildSpark(el, series) {
    if (!series?.length) return;
    const max = Math.max(...series, 1);
    el.setAttribute('points', series.map((v, i) => `${i * (100 / (series.length - 1))},${36 - (v / max) * 30}`).join(' '));
  }

  async function loadCreatorProducts() {
    const session = await ensureSession();
    if (!session) return;
    window._creatorProducts = {};
    const box = $('creatorList');
    try {
      const res = await fetch('/api/creator/products', { headers: { 'Authorization': `Bearer ${session.access_token}` } });
      const products = await res.json();
      products.forEach(p => window._creatorProducts[p.id] = p);
      updateAuthUI();
      if (!products.length) { box.innerHTML = `<div class="empty-state"><div class="icon">🛠️</div><h3>${currentLang === 'th' ? 'ยังไม่มีแอดออน' : 'No addons yet'}</h3><p>${currentLang === 'th' ? 'วางแอดออนแรกของคุณด้านบนเลย!' : 'Drop your first addon above!'}</p></div>`; return; }
      const labels = currentLang === 'th' ? CAT_LABELS : CAT_LABELS_EN;
      box.innerHTML = products.map((p, i) => `
        <div class="m-row reveal" style="animation-delay:${i * 0.07}s">
          <div class="m-avatar">${p.thumbnail_url ? `<img src="${p.thumbnail_url}" alt="">` : '📦'}</div>
          <div class="m-info"><b>${esc(p.name)}</b><span>${esc(labels[normCat(p.category)] || normCat(p.category))} • ฿${parseFloat(p.price).toFixed(2)}</span></div>
          <span class="badge pub">${currentLang === 'th' ? 'เปิดขายแล้ว' : 'Published'}</span>
          <div class="m-actions">
            <button class="btn-edit" onclick="openEditProduct('${p.id}')">${currentLang === 'th' ? 'แก้ไข' : 'Edit'}</button>
            <button class="btn-danger" onclick="deleteProduct('${p.id}')">${currentLang === 'th' ? 'ลบ' : 'Delete'}</button>
          </div>
        </div>`).join('');
      observeReveals(box); wireThumb(box);
    } catch { window._creatorProducts = {}; updateAuthUI(); box.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>${currentLang === 'th' ? 'โหลดไม่สำเร็จ' : 'Load Failed'}</h3></div>`; }
  }

  function openProductModal() {
    $('editProductId').value = '';
    $('modalProductTitle').textContent = t('modal_upload_title');
    $('productForm').reset();
    $('pCategory').value = 'Addons';
    $('pPrice').value = '0.00';
    $('fileHint').textContent = t('ph_file_zone');
    $('thumbHint').textContent = t('ph_thumb_zone');
    $('thumbPrev').style.display = 'none';
    $('fileError').style.display = 'none';
    pendingPreviews = []; pendingYouTube = [];
    renderPendingMedia();
    $('mediaManager').style.display = 'block';
    $('productModal').classList.add('active');
    document.body.style.overflow = 'hidden';
  }
  
  const priceInput = $('pPrice');
  if (priceInput) {
    priceInput.addEventListener('blur', function() {
      this.value = formatPriceField(this.value);
    });
  }

  async function openEditProduct(id) {
    const p = window._creatorProducts?.[id]; if (!p) return;
    $('editProductId').value = id;
    $('modalProductTitle').textContent = currentLang === 'th' ? 'แก้ไขแอดออน' : 'Edit Addon';
    $('pName').value = p.name || ''; $('pDesc').value = p.description || '';
    $('pPrice').value = formatPriceField(p.price);
    $('pCategory').value = normCat(p.category);
    $('fileHint').textContent = currentLang === 'th' ? '📦 เว้นว่างไว้เพื่อใช้ไฟล์เดิม' : '📦 Leave blank to keep existing file';
    $('fileError').style.display = 'none'; $('thumbPrev').style.display = 'none';
    pendingPreviews = []; pendingYouTube = [];
    $('mediaManager').style.display = 'block';
    await loadMediaManager(id);
    $('productModal').classList.add('active'); document.body.style.overflow = 'hidden';
  }

  async function loadMediaManager(productId) {
    const grid = $('mediaGrid');
    grid.innerHTML = `<p style="color:var(--muted);font-size:.8rem">${currentLang === 'th' ? 'กำลังโหลด...' : 'Loading...'}</p>`;
    try {
      const res = await fetch(`/api/products/${productId}/media`);
      const media = await res.json();
      if (!media.length) { grid.innerHTML = `<p style="color:var(--muted);font-size:.8rem">${currentLang === 'th' ? 'ยังไม่มีภาพตัวอย่าง — เพิ่มได้เลย' : 'No preview images yet — add some'}</p>`; return; }
      grid.innerHTML = media.map(m => `
        <div class="media-item">
          ${m.media_type === 'video'
            ? `<img src="https://img.youtube.com/vi/${m.media_url.split('/embed/')[1]}/mqdefault.jpg" alt="video"><div class="g-play">▶</div>`
            : `<img src="${m.media_url}" alt="preview">`}
          <button class="media-del" data-mid="${m.id}" onclick="deleteMedia('${productId}','${m.id}')">✕</button>
        </div>`).join('');
    } catch { grid.innerHTML = `<p style="color:var(--muted);font-size:.8rem">${currentLang === 'th' ? 'โหลดไม่สำเร็จ' : 'Load failed'}</p>`; }
  }

  $('previewFiles').addEventListener('change', async function () {
    if (!this.files.length) return;
    const productId = $('editProductId').value;
    if (productId) {
      showToast(currentLang === 'th' ? 'กำลังอัปโหลดรูปตัวอย่าง...' : 'Uploading preview images...');
      if (await uploadPreviewsNow(productId, this.files, null)) { showToast(currentLang === 'th' ? 'เพิ่มรูปตัวอย่างแล้ว!' : 'Preview images added!'); loadMediaManager(productId); }
    } else {
      for (const f of this.files) pendingPreviews.push(f);
      renderPendingMedia();
    }
    this.value = '';
  });

  async function addYouTube() {
    const url = $('ytUrl').value.trim();
    if (!url || !ytId(url)) return showToast(currentLang === 'th' ? 'วางลิงก์ YouTube ที่ถูกต้องก่อนนะ' : 'Please paste a valid YouTube link first', 'warn');
    const productId = $('editProductId').value;
    if (productId) {
      if (await uploadPreviewsNow(productId, null, [url])) { showToast(currentLang === 'th' ? 'เพิ่มวิดีโอแล้ว!' : 'Video added!'); $('ytUrl').value = ''; loadMediaManager(productId); }
    } else {
      pendingYouTube.push(url); $('ytUrl').value = ''; renderPendingMedia();
    }
  }

  async function deleteMedia(productId, mediaId) {
    if (!confirm(currentLang === 'th' ? 'ลบรูปตัวอย่างนี้?' : 'Delete this preview image?')) return;
    const session = await ensureSession();
    if (!session) return;
    try {
      const res = await fetch(`/api/creator/products/${productId}/media/${mediaId}`, {
        method: 'DELETE', headers: { 'Authorization': `Bearer ${session.access_token}` }
      });
      const data = await res.json();
      if (data.success) { showToast(currentLang === 'th' ? 'ลบแล้ว!' : 'Deleted!'); loadMediaManager(productId); }
      else showToast(data.message || (currentLang === 'th' ? 'ล้มเหลว' : 'Failed'), 'error');
    } catch { showToast(currentLang === 'th' ? 'ล้มเหลว' : 'Failed', 'error'); }
  }

  bindDropZone($('previewZone'), f => {
    const dt = new DataTransfer(); dt.items.add(f);
    $('previewFiles').files = dt.files;
    $('previewFiles').dispatchEvent(new Event('change'));
  });

  bindDropZone($('pFileZone'), f => assignFile($('pFile'), f));
  bindDropZone($('pThumbZone'), f => assignFile($('pThumb'), f));
  $('pFile').addEventListener('change', function () {
    const err = $('fileError'); if (!this.files[0]) return;
    $('fileHint').textContent = '📦 ' + this.files[0].name;
    const allowed = ['.mcaddon', '.mcpack', '.mcworld', '.zip'];
    const ext = this.files[0].name.slice(this.files[0].name.lastIndexOf('.')).toLowerCase();
    if (!allowed.includes(ext)) { err.textContent = `❌ ${currentLang === 'th' ? 'รองรับไฟล์' : 'File type'} "${ext}" ${currentLang === 'th' ? 'ไม่ได้' : 'not supported'}`; err.style.display = 'block'; this.value = ''; $('fileHint').textContent = t('ph_file_zone'); }
    else err.style.display = 'none';
  });
  $('pThumb').addEventListener('change', function () { if (this.files[0]) previewImage(this.files[0], $('thumbPrev'), $('thumbHint')); });

  $('productForm').addEventListener('submit', async e => {
    e.preventDefault();
    const btn = e.target.querySelector('button[type="submit"]'), original = btn.textContent;
    btn.disabled = true; btn.textContent = currentLang === 'th' ? '⏳ กำลังบันทึก...' : '⏳ Saving...';
    try {
      const id = $('editProductId').value;
      const session = await ensureSession();
      if (!session) { showToast(currentLang === 'th' ? 'กรุณาเข้าสู่ระบบ' : 'Please log in', 'error'); return; }
      const fd = new FormData();
      fd.append('name', $('pName').value.trim()); fd.append('description', $('pDesc').value.trim());
      fd.append('price', formatPrice($('pPrice').value) || '0.00'); fd.append('category', $('pCategory').value);
      if ($('pThumb').files[0]) fd.append('thumbnail', $('pThumb').files[0]);
      if ($('pFile').files[0]) fd.append('productFile', $('pFile').files[0]);
      if (!id && !$('pFile').files[0]) { showToast(currentLang === 'th' ? 'กรุณาอัปโหลดไฟล์แอดออน' : 'Please upload an addon file', 'error'); return; }
      const res = await fetch(id ? `/api/creator/products/${id}` : '/api/creator/products', {
        method: id ? 'PUT' : 'POST', headers: { 'Authorization': `Bearer ${session.access_token}` }, body: fd
      });
      const data = await res.json();
      if (data.success) {
        const pid = id || data.product?.id;
        if (pid && (pendingPreviews.length || pendingYouTube.length)) {
          await uploadPreviewsNow(pid, pendingPreviews, pendingYouTube);
        }
        pendingPreviews = []; pendingYouTube = [];
        closeModal('productModal');
        loadCreatorProducts();
        loadCreatorStats();
        invalidateStoreCache();
        await refreshStoreProducts();
        showToast(id ? (currentLang === 'th' ? 'อัปเดตแล้ว!' : 'Updated!') : (currentLang === 'th' ? 'เผยแพร่แล้ว!' : 'Published!'));
      } else showToast(data.message || (currentLang === 'th' ? 'ล้มเหลว' : 'Failed'), 'error');
    } catch { showToast(currentLang === 'th' ? 'อัปโหลดไม่สำเร็จ' : 'Upload failed', 'error'); }
    finally { btn.disabled = false; btn.textContent = original; }
  });

  async function deleteProduct(id) {
    if (!confirm(currentLang === 'th' ? 'ลบแอดออนนี้? การลบไม่สามารถย้อนกลับได้' : 'Delete this addon? This action cannot be undone.')) return;
    const session = await ensureSession();
    if (!session) return;
    try {
      const res = await fetch(`/api/creator/products/${id}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${session.access_token}` } });
      const data = await res.json();
      if (data.success) { 
        loadCreatorProducts(); 
        loadCreatorStats(); 
        invalidateStoreCache();
        await refreshStoreProducts();
        showToast(currentLang === 'th' ? 'ลบแล้ว' : 'Deleted'); 
      } else showToast(data.message || (currentLang === 'th' ? 'ล้มเหลว' : 'Failed'), 'error');
    } catch { showToast(currentLang === 'th' ? 'ล้มเหลว' : 'Failed', 'error'); }
  }

  async function loadUserLibrary({ silent = false } = {}) {
    const session = await ensureSession();
    if (!session) {
      _userPurchases = [];
      clearUserLibraryUI();
      applyFilters();
      return;
    }
    const grid = $('libraryGrid');
    if (!silent) grid.innerHTML = '<div class="skeleton"></div>'.repeat(2);
    try {
      const res = await fetch('/api/user/library', { headers: { 'Authorization': `Bearer ${session.access_token}` } });
      const purchases = await res.json();
      _userPurchases = purchases.map(p => p.products?.id || p.product_id).filter(Boolean);
      grid.innerHTML = '';
      if (!purchases.length) {
        grid.innerHTML = `<div class="empty-state"><div class="icon">📚</div><h3>${currentLang === 'th' ? 'ยังไม่มีคำสั่งซื้อ' : 'No purchases yet'}</h3><button class="btn btn-primary btn-sm" onclick="switchView('store')">${currentLang === 'th' ? 'เลือกชมร้าน' : 'Browse Store'}</button></div>`;
        return;
      }
      purchases.forEach((item, i) => {
        const p = item.products || item;
        const card = document.createElement('div'); card.className = 'card reveal';
        card.style.animationDelay = `${Math.min(i, 8) * 0.07}s`;
        card.innerHTML = `
          <div class="thumb">
            ${p.thumbnail_url ? `<img src="${p.thumbnail_url}" alt="${esc(p.name)}">` : `<span class="fallback">📦</span>`}
          </div>
          <div class="card-body">
            <div>
              <h3 style="margin:0 0 4px 0;">${esc(p.name)}</h3>
              <p class="creator">${currentLang === 'th' ? 'ซื้อเมื่อ' : 'Purchased on'} ${new Date(item.created_at).toLocaleDateString(currentLang === 'th' ? 'th-TH' : 'en-US')} • ${currentLang === 'th' ? 'พร้อมดาวน์โหลด' : 'Ready to download'}</p>
            </div>
            <div class="card-foot">
              <button class="btn btn-primary btn-sm download-btn" data-product-id="${p.id}" data-product-name="${esc(p.name)}">⬇️ ${currentLang === 'th' ? 'ดาวน์โหลด' : 'Download'}</button>
            </div>
          </div>
        `;
        card.querySelector('.download-btn').addEventListener('click', () => {
          secureDownload(card.querySelector('.download-btn').dataset.productId, card.querySelector('.download-btn').dataset.productName);
        });
        grid.appendChild(card);
      });
      observeReveals(grid); wireThumb(grid);
    } catch { grid.innerHTML = `<div class="empty-state"><div class="icon">⚠️</div><h3>${currentLang === 'th' ? 'โหลดไม่สำเร็จ' : 'Load Failed'}</h3></div>`; }
  }

  async function secureDownload(id, name) {
    try {
      showToast(`${currentLang === 'th' ? 'กำลังสร้างลิงก์ดาวน์โหลด' : 'Generating download link for'} ${name}...`);
      const session = await ensureSession();
      if (!session) return;
      const res = await fetch('/api/downloads', { method: 'POST', headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${session.access_token}` }, body: JSON.stringify({ productId: id }) });
      const data = await res.json();
      if (data.success) { const a = document.createElement('a'); a.href = data.url; a.download = name; document.body.appendChild(a); a.click(); a.remove(); showToast(currentLang === 'th' ? 'เริ่มดาวน์โหลด!' : 'Download started!'); }
      else showToast(data.message || (currentLang === 'th' ? 'ดาวน์โหลดไม่สำเร็จ' : 'Download failed'), 'error');
    } catch (err) {
      console.error('secureDownload error:', err);
      showToast(t('msg_network_error'), 'error');
    }
  }

  function openAuthModal() { $('authModal').classList.add('active'); document.body.style.overflow = 'hidden'; }
  function closeModal(id) {
    const modal = $(id);
    if (!modal) return;
    if (id === 'detailModal' && window.innerWidth <= 820) {
      modal.classList.add('closing');
      const box = modal.querySelector('.modal-box');
      box.addEventListener('transitionend', function handler() {
        modal.classList.remove('active', 'closing');
        box.removeEventListener('transitionend', handler);
        document.body.style.overflow = '';
      }, { once: true });
      setTimeout(() => {
        if (modal.classList.contains('closing')) {
          modal.classList.remove('active', 'closing');
          document.body.style.overflow = '';
        }
      }, 500);
    } else {
      modal.classList.remove('active');
      document.body.style.overflow = '';
    }
  }
  function toggleAuthMode() {
    isSignUp = !isSignUp;
    $('authTitle').textContent = isSignUp ? (currentLang === 'th' ? 'สร้างบัญชี' : 'Sign Up') : t('auth_login_title');
    $('authToggleText').textContent = isSignUp ? t('auth_toggle_login') : t('auth_toggle_signup');
    $('signUpFields').style.display = isSignUp ? 'block' : 'none';
    $('authConfirmPassword').style.display = isSignUp ? 'block' : 'none';
  }
  async function handleAuth() {
    const email = $('authEmail').value.trim(), password = $('authPassword').value;
    const btn = $('authSubmit'), original = btn.textContent;
    if (!email || !password) { showToast(t('msg_fill_all'), 'error'); return; }
    btn.disabled = true; btn.textContent = currentLang === 'th' ? '⏳ กำลังดำเนินการ...' : '⏳ Processing...';
    try {
      if (isSignUp) {
        const username = $('authUsername').value.trim(), ign = $('authIgn').value.trim(), confirm = $('authConfirmPassword').value;
        const phone = $('authPhone').value.trim();
        if (!username) { showToast(t('msg_username_req'), 'error'); return; }
        if (!phone || !/^0\d{8,9}$/.test(phone)) { showToast(t('msg_phone_invalid'), 'error'); return; }
        if (!$('authTerms').checked) { showToast(t('msg_terms_req'), 'error'); return; }
        if (password !== confirm) { showToast(t('msg_pass_mismatch'), 'error'); return; }
        if (password.length < 6) { showToast(t('msg_pass_short'), 'error'); return; }
        const { error } = await supabaseClient.auth.signUp({
          email, password,
          options: { data: { username, minecraft_ign: ign || 'Steve', phone, role: selectedRole, terms_accepted: true } }
        });
        if (error) showToast(error.message, 'error'); else { showToast(`${t('msg_welcome')}, ${username}!`); toggleAuthMode(); }
      } else {
        const { data, error } = await supabaseClient.auth.signInWithPassword({ email, password });
        if (error) {
          showToast(error.message, 'error');
        } else {
          currentUser = data.user;
          updateAuthUI();
          closeModal('authModal');
          showToast(currentLang === 'th' ? 'เข้าสู่ระบบแล้ว!' : 'Logged in!');
          loadCreatorProducts();
          loadUserLibrary();
        }
      }
    } finally { btn.disabled = false; btn.textContent = original; }
  }
  
  function updateAuthUI() {
    const name = currentUser?.user_metadata?.username || currentUser?.email?.split('@')[0] || 'User';
    const btn = $('authBtn'), logged = !!currentUser, creator = isCreator();
    if(!btn) return;
    // Keep wallet access in sync with auth immediately, even before the async wallet fetch finishes.
    updateWalletUI();

    $('navDashboard').style.display = logged && creator ? 'inline-block' : 'none';
    $('navProfile').style.display = logged ? 'inline-block' : 'none';
    $('navAccount').style.display = logged ? 'inline-block' : 'none';
    
    if (logged) { 
      btn.textContent = '👤 ' + name; 
      btn.classList.add('logged'); 
      btn.onclick = () => { supabaseClient.auth.signOut(); }; 
    }
    else { 
      btn.textContent = t('btn_login'); 
      btn.classList.remove('logged'); 
      btn.onclick = openAuthModal; 
    }
    
    $('mDashboard').style.display = logged && creator ? 'flex' : 'none';
    $('mProfile').style.display = logged ? 'flex' : 'none';
    $('mAccount').style.display = logged ? 'flex' : 'none';
    $('mDivider').style.display = logged ? 'block' : 'none';
    
    const mA = $('mAuth');
    if (logged) { 
      mA.innerHTML = `<span>🚪</span> ${currentLang === 'th' ? 'ออกจากระบบ' : 'Logout'} (${esc(name)})`; 
      mA.onclick = () => { supabaseClient.auth.signOut(); closeMenu(); }; 
    }
    else { 
      mA.innerHTML = `<span>🔑</span> ${t('menu_login')}`; 
      mA.onclick = () => { openAuthModal(); closeMenu(); }; 
    }
  }

  document.addEventListener('keydown', e => {
    if (e.key === 'Escape') { document.querySelectorAll('.modal.active').forEach(m => closeModal(m.id)); closeCart(); closeMenu(); }
    if (e.key === 'ArrowLeft' && $('detailModal').classList.contains('active')) galleryNav(-1);
    if (e.key === 'ArrowRight' && $('detailModal').classList.contains('active')) galleryNav(1);
  });

  // Initialize
  buildChips();
  setupProductGridEvents();
  observeReveals(document);
  renderCart();
  renderDiscoveryPanels();
  updateWalletUI();
  loadFeaturedPreview();
  
  (async () => {
    await initAuth();
    setupRealtime();
    updateLanguage(currentLang);
  })();
  
  if ('serviceWorker' in navigator) window.addEventListener('load', () => { navigator.serviceWorker.register('/sw.js').catch(() => {}); });
</script>
</body>
</html>
