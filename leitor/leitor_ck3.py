#!/usr/bin/env python3
"""Crown of Machines - leitor de telemetria CK3 -> JSON (contrato v0.2).

Gera <player>.json (completo, com os campos privados) e <player>.public.json
(sem os campos privados) no contrato v0.2, pro painel do Guilherme consumir.

Dois modos:
  --mode sim  : telemetria SIMULADA evolutiva. Funciona agora, sem o jogo,
                pra exercitar o pipeline inteiro e o painel.
  --mode save : le o save .ck3 mais recente. BEST-EFFORT e NAO testado in-game:
                hoje extrai a DATA com confianca e deixa o resto null (null =
                "nao sei", nunca 0). Os demais campos sao mapeados quando o
                Gustavo mandar um autosave de exemplo.

Uso (loop a cada 30s, jogador ronan, simulado):
  python3 leitor_ck3.py --player ronan --mode sim --loop 30

Modo save (jogo rodando com -debug_mode, autosave mensal):
  python3 leitor_ck3.py --player ronan --mode save \
      --save-dir "~/Documents/Paradox Interactive/Crusader Kings III/save games" \
      --log     "~/Documents/Paradox Interactive/Crusader Kings III/logs/game.log" \
      --loop 30

Mesmo programa serve pros dois PCs: troca o --player.
"""
import argparse
import glob
import json
import os
import re
import sys
import time
import zipfile

SCHEMA_VERSION = "0.2"
PRIVATE_FIELDS = ["active_schemes"]  # nunca vao pro adversario

# ordem do contrato v0.2 (generated_at e campo OPCIONAL, pra staleness)
CONTRACT_FIELDS = [
    "schema_version", "match_id", "player", "sequence", "game_date",
    "ruler_id", "ruler_name", "dynasty_id", "primary_title", "counties",
    "gold", "prestige", "piety", "renown_total", "renown_earned",
    "renown_spent", "alive", "has_heir", "at_war", "active_schemes",
    "game_over", "private", "generated_at",
]


def base_record(player, match_id):
    rec = {k: None for k in CONTRACT_FIELDS}
    rec["schema_version"] = SCHEMA_VERSION
    rec["match_id"] = match_id
    rec["player"] = player
    rec["sequence"] = 0
    rec["game_over"] = False           # NUNCA setado pelo leitor; so o juiz confirma
    rec["private"] = list(PRIVATE_FIELDS)
    return rec


# ---------------- estado persistente (deltas de renome + sequence) ----------------
def load_state(path):
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def save_json(path, obj):
    tmp = path + ".tmp"
    with open(tmp, "w", encoding="utf-8") as f:
        json.dump(obj, f, ensure_ascii=False, indent=2)
    os.replace(tmp, path)


def update_renown(state, renown_total):
    """renown_earned = soma dos deltas POSITIVOS (conta ate o que foi gasto);
       renown_spent  = soma dos |deltas negativos|. Fonte: serie de renown_total."""
    if renown_total is None:
        return state.get("renown_earned_acc"), state.get("renown_spent_acc")
    earned = state.get("renown_earned_acc") or 0
    spent = state.get("renown_spent_acc") or 0
    prev = state.get("last_renown_total")
    if prev is not None:
        d = renown_total - prev
        if d > 0:
            earned += d
        elif d < 0:
            spent += -d
    state["last_renown_total"] = renown_total
    state["renown_earned_acc"] = earned
    state["renown_spent_acc"] = spent
    return earned, spent


# ---------------- modo SIM (funciona sem o jogo) ----------------
# identidade inicial por jogador (sim): Ronan em Munster, Guilherme em Connacht
SIM_SEED = {
    "ronan":     {"ruler_id": 1001, "ruler_name": "Murchad", "dynasty_id": 500, "primary_title": "d_munster"},
    "guilherme": {"ruler_id": 2001, "ruler_name": "Aed",     "dynasty_id": 600, "primary_title": "d_connacht"},
}


def produce_sim(state, player):
    import random
    ident = SIM_SEED.get(player, {"ruler_id": 9001, "ruler_name": player,
                                  "dynasty_id": 900, "primary_title": "d_unknown"})
    s = state.setdefault("sim", {
        "year": 1066, "month": 9, "day": 15, "renown_total": 0,
        "gold": 100, "prestige": 0, "piety": 0, "counties": 4,
        "at_war": False, "active_schemes": 0, "alive": True, "has_heir": True,
        **ident,
    })
    s["month"] += 1
    if s["month"] > 12:
        s["month"] = 1
        s["year"] += 1
    s["renown_total"] += random.randint(2, 9)
    if random.random() < 0.15:                      # gasto ocasional (legado)
        s["renown_total"] = max(0, s["renown_total"] - random.randint(50, 150))
    s["gold"] = max(0, s["gold"] + random.randint(-20, 40))
    s["prestige"] += random.randint(1, 6)
    s["piety"] += random.randint(0, 4)
    if random.random() < 0.08:
        s["counties"] += 1
    if random.random() < 0.10:
        s["at_war"] = not s["at_war"]
    s["active_schemes"] = random.randint(0, 2)
    return {
        "game_date": f'{s["year"]:04d}-{s["month"]:02d}-{s["day"]:02d}',
        "ruler_id": s["ruler_id"], "ruler_name": s["ruler_name"],
        "dynasty_id": s["dynasty_id"], "primary_title": s["primary_title"],
        "counties": s["counties"], "gold": s["gold"], "prestige": s["prestige"],
        "piety": s["piety"], "renown_total": s["renown_total"],
        "alive": s["alive"], "has_heir": s["has_heir"], "at_war": s["at_war"],
        "active_schemes": s["active_schemes"],
    }


# ---------------- modo SAVE (le save em texto do CK3) ----------------
def find_latest_save(save_dir):
    save_dir = os.path.expanduser(save_dir)
    saves = glob.glob(os.path.join(save_dir, "**", "*.ck3"), recursive=True)
    return max(saves, key=os.path.getmtime) if saves else None


def read_gamestate_text(path):
    """Texto do gamestate, ou None se for ironman/binario."""
    if zipfile.is_zipfile(path):
        with zipfile.ZipFile(path) as z:
            name = next((n for n in z.namelist() if n.endswith("gamestate")), None)
            if not name:
                return None
            raw = z.read(name)
    else:
        with open(path, "rb") as f:
            raw = f.read()
    try:
        txt = raw.decode("utf-8")
    except UnicodeDecodeError:
        txt = raw.decode("latin-1", errors="replace")
    if "\x00" in txt[:4000]:
        return None                                  # provavelmente ironman/binario
    return txt


# ---- parser de blocos aninhados do save (texto Clausewitz/Jomini) ----
def _block_after(s, br):
    depth = 0
    for i in range(br, len(s)):
        c = s[i]
        if c == "{":
            depth += 1
        elif c == "}":
            depth -= 1
            if depth == 0:
                return s[br + 1:i]
    return ""


def _key_block(s, key, start=0):
    if not s:
        return None
    m = re.search(r"(?m)^[ \t]*" + re.escape(key) + r"=\s*\{", s[start:])
    if not m:
        return None
    return _block_after(s, start + m.end() - 1)


def _num(s, pattern, cast=float):
    m = re.search(pattern, s) if s else None
    try:
        return cast(m.group(1)) if m else None
    except (ValueError, TypeError):
        return None


def _round(x):
    return int(round(x)) if isinstance(x, (int, float)) else None


def _house_to_dynasty(txt, house):
    if house is None:
        return None
    dyns = _key_block(txt, "dynasties")
    dh = _key_block(dyns, "dynasty_house") if dyns else None
    hb = _key_block(dh, str(house)) if dh else None
    return _num(hb, r"\bdynasty=(\d+)", int)


def _index_titles(lt):
    """id -> (key, holder, de_facto_liege) de todos os titulos, numa passada."""
    idx = {}
    if not lt:
        return idx
    for m in re.finditer(r"(?m)^(\d+)=\{", lt):
        tid = m.group(1)
        seg = lt[m.end() - 1: m.end() - 1 + 8000]
        hp = seg.find("history=")           # holder/liege ficam antes da history
        head = seg[:hp] if hp != -1 else seg
        k = re.search(r"\bkey=([A-Za-z]_[A-Za-z0-9_]+)", head)
        h = re.search(r"\bholder=(\d+)", head)
        df = re.search(r"\bde_facto_liege=(\d+)", head)
        idx[tid] = (k.group(1) if k else None,
                    h.group(1) if h else None,
                    df.group(1) if df else None)
    return idx


def _realm_counties(idx, pid):
    """Condados cujo topo da cadeia de_facto_liege e segurado pelo jogador
    (= territorio do reino, incluindo vassalos)."""
    def top_holder(tid):
        seen = set()
        while tid in idx and tid not in seen:
            seen.add(tid)
            _, h, df = idx[tid]
            if df is None:
                return h
            tid = df
        return idx.get(tid, (None, None, None))[1]
    return sum(1 for tid, (k, h, df) in idx.items()
               if k and k.startswith("c_") and top_holder(tid) == pid)


def parse_save(path, ruler_id=None, dynasty_id=None):
    """Le um save do CK3 em TEXTO (nao-ironman, ou gerado com -debug_mode) e
    extrai os campos do contrato v0.2. Save ironman (binario) nao e suportado.
    Numa partida multiplayer, escolhe o jogador por --dynasty-id (preferido,
    sobrevive a sucessao) ou --ruler-id."""
    data = {}
    note = None
    txt = read_gamestate_text(path)
    if txt is None:
        return data, "save ironman/binario: rode o CK3 com -debug_mode pra gerar save em texto"

    m = re.search(r"(?m)^date=(\d+)\.(\d+)\.(\d+)", txt)
    if m:
        y, mo, d = map(int, m.groups())
        data["game_date"] = f"{y:04d}-{mo:02d}-{d:02d}"

    mp = re.search(r"currently_played_characters=\{([^}]*)\}", txt)
    played = re.findall(r"\d+", mp.group(1)) if mp else []
    if not played:
        return data, "nao achei jogadores (currently_played_characters)"

    # Seguranca: identificacao que falha PARA o leitor; nunca substitui um
    # governante por outro (evita vazar tramas/dados privados do adversario).
    living = _key_block(txt, "living")
    pid = None
    if dynasty_id is not None:                 # escolhe pelo dono da dinastia
        for cid in played:
            cb = _key_block(living, cid)
            if cb and _house_to_dynasty(txt, _num(cb, r"dynasty_house=(\d+)", int)) == int(dynasty_id):
                pid = cid
                break
        if pid is None:
            return None, (f"dinastia {dynasty_id} nao encontrada entre os jogadores: "
                          "leitor PARADO, sem substituir governante. Chamar o juiz.")
    elif ruler_id is not None:
        if str(ruler_id) in played and _key_block(living, str(ruler_id)):
            pid = str(ruler_id)
        else:
            return None, (f"ruler-id {ruler_id} nao esta entre os jogadores: "
                          "leitor PARADO, sem substituir governante. Chamar o juiz.")
    else:
        if len(played) == 1:
            pid = played[0]                    # single-player: unico jogado, seguro
        else:
            return None, ("varios jogadores no save e nenhum seletor: leitor PARADO. "
                          "Passe --dynasty-id ou --ruler-id (nao escolho sozinho, pra nao vazar dados).")
    data["ruler_id"] = int(pid)

    cb = _key_block(living, pid)
    if not cb:
        return data, (note or f"personagem {pid} nao esta em living (morto / game over?)")

    mn = re.search(r'first_name="([^"]*)"', cb)
    if mn:
        data["ruler_name"] = mn.group(1)
    data["alive"] = True
    house = _num(cb, r"dynasty_house=(\d+)", int)

    ad = _key_block(cb, "alive_data")
    if ad:
        data["gold"] = _round(_num(ad, r"gold=\{\s*value=([\d.]+)"))
        pr = _key_block(ad, "prestige")
        data["prestige"] = _round(_num(pr, r"currency=([\d.]+)"))
        pi = _key_block(ad, "piety")
        data["piety"] = _round(_num(pi, r"currency=([\d.]+)"))

    outer = _key_block(txt, "landed_titles")
    lt = _key_block(outer, "landed_titles") if outer else None
    idx = _index_titles(lt)
    ld = _key_block(cb, "landed_data")
    if ld:
        dm = re.search(r"domain=\{([^}]*)\}", ld)
        domain = dm.group(1).split() if dm else []
        data["has_heir"] = bool(re.search(r"succession=\{\s*\d+", ld))
        if domain and domain[0] in idx:
            data["primary_title"] = idx[domain[0]][0]   # 1o do dominio
    if idx:
        data["counties"] = _realm_counties(idx, pid)     # reino inteiro (de facto)

    dynid = _house_to_dynasty(txt, house)
    if dynid is not None:
        data["dynasty_id"] = dynid
        dyns = _key_block(txt, "dynasties")
        inner = _key_block(dyns, "dynasties") if dyns else None
        db = _key_block(inner, str(dynid)) if inner else None
        dp = _key_block(db, "prestige")        # renome da dinastia fica em "prestige"
        if dp:
            data["renown_total"] = _round(_num(dp, r"currency=([\d.-]+)"))
            # accumulated cru -> build_record desconta o inicial da partida
            data["renown_accumulated"] = _num(dp, r"accumulated=([\d.-]+)")

    wars = _key_block(txt, "wars")
    data["at_war"] = bool(wars and re.search(r"\b" + pid + r"\b", wars))
    sch = _key_block(txt, "schemes")
    data["active_schemes"] = len(re.findall(r"\bowner=" + pid + r"\b", sch)) if sch else 0
    return data, note


# ---------------- log do jogo: eventos de fluxo (morte/guerra) ----------------
def scan_log_events(log_path, state):
    log_path = os.path.expanduser(log_path)
    events = []
    try:
        size = os.path.getsize(log_path)
    except OSError:
        return events
    off = state.get("log_offset", 0)
    if off > size:                                   # log rotacionou
        off = 0
    with open(log_path, "r", encoding="utf-8", errors="replace") as f:
        f.seek(off)
        for line in f:
            if "COM_TELEMETRY|" in line:
                events.append(line.split("COM_TELEMETRY|", 1)[1].strip())
        state["log_offset"] = f.tell()
    return events


# ---------------- montagem do registro + saida ----------------
def public_view(rec):
    pub = dict(rec)
    for k in rec.get("private") or []:
        pub.pop(k, None)
    pub["private"] = []
    return pub


def build_record(args, state):
    note = None
    if args.mode == "sim":
        data = produce_sim(state, args.player)
    else:
        save_path = find_latest_save(args.save_dir) if args.save_dir else None
        if save_path:
            data, note = parse_save(save_path, ruler_id=args.ruler_id,
                                    dynasty_id=args.dynasty_id)
        else:
            data, note = {}, "nenhum save .ck3 encontrado em --save-dir"
    if data is None:                       # identificacao falhou -> nao emite nada
        return None, note
    rec = base_record(args.player, args.match_id)
    rec.update({k: v for k, v in data.items() if k in rec})
    # renome ADQUIRIDO na competicao: desconta o acumulado inicial da dinastia
    acc = data.get("renown_accumulated")
    if acc is not None:
        cur = rec.get("renown_total") or 0
        if "renown_acc0" not in state:
            state["renown_acc0"] = acc          # baseline fixado na 1a leitura
            state["renown_cur0"] = cur
        earned = acc - state["renown_acc0"]
        spent = earned - (cur - state.get("renown_cur0", 0))
        rec["renown_earned"] = _round(max(0, earned))
        rec["renown_spent"] = _round(max(0, spent))
    elif rec.get("renown_earned") is None:
        # sim: sem accumulated -> estima por deltas do renown_total
        rec["renown_earned"], rec["renown_spent"] = update_renown(state, rec["renown_total"])
    state["sequence"] = state.get("sequence", 0) + 1
    rec["sequence"] = state["sequence"]
    # hora UTC desta emissao (wall-clock), pro painel detectar staleness
    rec["generated_at"] = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    return rec, note


def tick(args):
    out = args.out or f"{args.player}.json"
    pub_out = re.sub(r"\.json$", "", out) + ".public.json"
    # estado separado por partida/modo/jogador, pra uma campanha sim nao
    # contaminar os acumulados da partida oficial (save)
    state_path = args.state or os.path.join("state", args.match_id, args.mode,
                                             f"{args.player}.json")
    os.makedirs(os.path.dirname(state_path) or ".", exist_ok=True)
    state = load_state(state_path)
    rec, note = build_record(args, state)
    if rec is None:                        # leitor parado: nao sobrescreve o json do jogador
        print(f"[JUIZ] leitor PARADO para {args.player}: {note}", file=sys.stderr)
        return
    if args.log:
        for ev in scan_log_events(args.log, state):
            if ev.startswith("death"):
                # morte e' CANDIDATO a game over; quem confirma e o juiz (Gustavo).
                print(f"[JUIZ] marcador de morte em {rec['game_date']}: confirmar se "
                      f"e sucessao (jogo segue) ou game over de {args.player}", file=sys.stderr)
            elif ev.startswith("war"):
                print(f"[info] evento de guerra ({ev}) em {rec['game_date']}", file=sys.stderr)
    save_json(out, rec)
    save_json(pub_out, public_view(rec))
    save_json(state_path, state)
    line = (f"[{args.player}] seq={rec['sequence']} data={rec['game_date']} "
            f"renome={rec['renown_total']} (ganho~{rec['renown_earned']}, "
            f"gasto~{rec['renown_spent']})")
    if note:
        line += f"  | nota: {note}"
    print(line)


def main():
    ap = argparse.ArgumentParser(description="Leitor de telemetria CK3 -> JSON v0.2")
    ap.add_argument("--player", required=True, choices=["ronan", "guilherme"])
    ap.add_argument("--match-id", default="irlanda_001")
    ap.add_argument("--mode", default="sim", choices=["sim", "save"])
    ap.add_argument("--save-dir", help="pasta de saves do CK3 (modo save)")
    ap.add_argument("--dynasty-id", type=int,
                    help="id da dinastia do jogador (modo save, MP; preferido: sobrevive a sucessao)")
    ap.add_argument("--ruler-id", type=int,
                    help="id do personagem do jogador (modo save, MP; alternativa ao --dynasty-id)")
    ap.add_argument("--log", help="caminho do game.log do CK3 (eventos de fluxo)")
    ap.add_argument("--out", help="json de saida (default <player>.json)")
    ap.add_argument("--state", help="estado persistente (default .<player>_state.json)")
    ap.add_argument("--loop", type=float, default=0,
                    help="segundos entre leituras; 0 = roda uma vez")
    args = ap.parse_args()
    if args.loop > 0:
        print(f"leitor em loop a cada {args.loop}s (ctrl-c pra parar)")
        while True:
            tick(args)
            time.sleep(args.loop)
    else:
        tick(args)


if __name__ == "__main__":
    main()
