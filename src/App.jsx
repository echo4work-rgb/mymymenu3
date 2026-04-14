import React, { useEffect, useMemo, useRef, useState } from "react";
import { toPng } from "html-to-image";

const STORAGE_KEY = "mymymenu_history_v1";
const ingredientMap = { "西红柿": "番茄", "蛋": "鸡蛋", "青菜": "时蔬", "蔬菜": "时蔬", "土豆": "马铃薯", "排骨": "小排", "豆腐": "嫩豆腐", "面条": "手作面" };
const phraseMap = [[/西红柿/g, "番茄"], [/炒蛋/g, "滑蛋"], [/红烧/g, "酱烧"], [/清蒸/g, "清蒸"], [/炖/g, "慢炖"], [/煎/g, "香煎"], [/炸/g, "酥炸"]];
const soloDescriptions = ["给自己做一顿热的，今天就已经很不错。", "不赶时间的时候，连一餐饭都会变得温柔。", "简单一点，也能把这一刻照顾好。", "一个人的晚餐，不热闹，但很安稳。"];
const familyDescriptions = ["这一桌是热的，家里的气氛也跟着慢慢暖起来。", "有汤有菜的时候，晚餐就像把人重新聚在一起。", "不是节日也没关系，认真做一顿饭本身就是一种温柔。", "家常的一桌，最适合慢慢吃，也最适合一起说话。"];

function cleanInput(input) {
  return input.replace(/[^\u4e00-\u9fa5a-zA-Z0-9,\s，、\/]/g, "").replace(/\s+/g, " ").trim();
}
function normalizeDishName(input) {
  let value = cleanInput(input);
  phraseMap.forEach(([pattern, replacement]) => { value = value.replace(pattern, replacement); });
  Object.entries(ingredientMap).forEach(([from, to]) => { value = value.replaceAll(from, to); });
  return value || "今日料理";
}
function detectDishType(name) {
  if (/面|粉|米线/.test(name)) return "noodle";
  if (/汤|羹/.test(name)) return "soup";
  if (/牛|猪|鸡|排骨|小排|肉/.test(name)) return "meat";
  if (/鱼|虾|蟹/.test(name)) return "seafood";
  if (/菜|蔬|豆腐/.test(name)) return "vegetable";
  if (/饭/.test(name)) return "rice";
  return "default";
}
function generateMenuStyledNameByType(home, seed) {
  const patterns = {
    meat: [(h) => `慢炖${h}`, (h) => `酱香${h}`, (h) => `${h}・主味`, (h) => `${h}・风味`],
    soup: [(h) => `清汤${h}`, (h) => `热汤${h}`, (h) => `${h}・暖食`, (h) => `慢煮${h}`],
    noodle: [(h) => `手作${h}`, (h) => `热汤${h}`, (h) => `${h}・一碗`, (h) => `今日${h}`],
    vegetable: [(h) => `清炒${h}`, (h) => `${h}・小品`, (h) => `时蔬${h}`, (h) => `轻炒${h}`],
    seafood: [(h) => `清蒸${h}`, (h) => `鲜味${h}`, (h) => `${h}・当日`, (h) => `现做${h}`],
    rice: [(h) => `${h}・主食`, (h) => `热腾腾${h}`, (h) => `今日${h}`, (h) => `${h}・一份`],
    default: [(h) => `家常${h}`, (h) => `${h}・风味`, (h) => `今日${h}`, (h) => `${h}・料理`],
  };
  const type = detectDishType(home);
  const arr = patterns[type] || patterns.default;
  return arr[seed % arr.length](home);
}
function generateNames(input) {
  const home = normalizeDishName(input);
  const seed = home.length || 1;
  return { raw: input, home, menu: generateMenuStyledNameByType(home, seed), solo: `${home}，今天也刚刚好`, family: `今天给家人的${home}` };
}
function generateDescription(mode, dishes, note) {
  if (note.trim()) return note.trim();
  const count = dishes.length;
  const types = new Set(dishes.map((d) => detectDishType(d.home)));
  if (mode === "solo") {
    if (count >= 3) return "这一餐有主菜也有热汤，留给自己的时间也因此完整了一点。";
    if (types.has("soup") && types.has("noodle")) return "有热汤也有主食的时候，一顿饭就会把人安稳地接住。";
    return soloDescriptions[count % soloDescriptions.length];
  }
  if (count >= 4) return "有菜有汤的一桌，最适合把家里人慢慢聚在一起。";
  if (types.has("meat") && types.has("vegetable")) return "有主菜也有时蔬，刚好是一顿让人安心的家常晚餐。";
  return familyDescriptions[count % familyDescriptions.length];
}
function todayText() {
  const d = new Date();
  return `${d.getFullYear()}.${String(d.getMonth()+1).padStart(2,"0")}.${String(d.getDate()).padStart(2,"0")}`;
}

export default function App() {
  const [mode, setMode] = useState("solo");
  const [viewMode, setViewMode] = useState("menu");
  const [dishInput, setDishInput] = useState("");
  const [note, setNote] = useState("");
  const [selectedStyle, setSelectedStyle] = useState("menu");
  const [menuDishes, setMenuDishes] = useState([]);
  const [images, setImages] = useState([]);
  const [history, setHistory] = useState([]);
  const [saveMessage, setSaveMessage] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const fileRef = useRef(null);
  const previewRef = useRef(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) setHistory(JSON.parse(raw));
    } catch {}
  }, []);
  useEffect(() => {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(history));
  }, [history]);

  const generatedDescription = useMemo(() => generateDescription(mode, menuDishes, note), [mode, menuDishes, note]);

  const addDishToMenu = () => {
    const raw = cleanInput(dishInput);
    if (!raw) return;
    const parts = raw.split(/[，,、\/\n]+/).map((item) => cleanInput(item)).filter(Boolean);
    const nextItems = parts.map((part) => ({ id: `${part}-${Math.random().toString(36).slice(2, 8)}`, ...generateNames(part) }));
    setMenuDishes((prev) => [...prev, ...nextItems]);
    setDishInput("");
  };

  const updateDish = (id, newValue) => {
    setMenuDishes((prev) => prev.map((dish) => dish.id === id ? { ...dish, ...generateNames(newValue) } : dish));
  };

  const removeDish = (id) => {
    if (!window.confirm("删除这道菜？")) return;
    setMenuDishes((prev) => prev.filter((d) => d.id !== id));
  };

  const onUpload = (e) => {
    const files = Array.from(e.target.files || []).slice(0, 5);
    const next = files.map((file) => ({ id: `${file.name}-${file.size}-${Math.random().toString(36).slice(2,7)}`, url: URL.createObjectURL(file), name: file.name }));
    setImages(next);
    e.target.value = "";
  };

  const saveCurrentMenu = () => {
    const item = { id: `menu-${Date.now()}`, mode, viewMode, selectedStyle, dishes: menuDishes, note, images, date: todayText() };
    setHistory((prev) => [item, ...prev].slice(0, 20));
    setSaveMessage("已保存在当前浏览器");
    setTimeout(() => setSaveMessage(""), 1800);
  };

  const loadSavedMenu = (item) => {
    setMode(item.mode || "solo");
    setViewMode(item.viewMode || "menu");
    setSelectedStyle(item.selectedStyle || "menu");
    setMenuDishes(item.dishes || []);
    setNote(item.note || "");
    setImages(item.images || []);
  };

  const deleteSavedMenu = (id) => {
    setHistory((prev) => prev.filter((item) => item.id !== id));
  };

  const exportImage = async () => {
    if (!previewRef.current || isExporting) return;
    try {
      setIsExporting(true);
      await new Promise((r) => setTimeout(r, 300));
      const dataUrl = await toPng(previewRef.current, { cacheBust: true, pixelRatio: 2, backgroundColor: "#ffffff" });
      const link = document.createElement("a");
      link.download = `mymymenu-${todayText()}.png`;
      link.href = dataUrl;
      link.click();
      setSaveMessage("已生成，可以发了");
      setTimeout(() => setSaveMessage(""), 1800);
    } catch {
      alert("导出失败，请重试一次");
    } finally {
      setIsExporting(false);
    }
  };

  const menuLines = menuDishes.map((dish, index) => {
    if (selectedStyle === "home") return dish.home;
    if (selectedStyle === "social") return mode === "solo" ? dish.solo : dish.family;
    return generateMenuStyledNameByType(dish.home, dish.home.length + index * 3);
  });

  const coverTitle = mode === "solo" ? "今天的这一餐" : "今晚吃什么";
  const coverSub = mode === "solo" ? "一个人的晚餐" : "家里的晚餐";

  return (
    <div className="app-shell">
      <div className="panel">
        <h1>MyMyMenu Demo</h1>
        <p className="muted">家庭菜单生成网页版原型</p>

        <div className="field">
          <label>用餐模式</label>
          <div className="segmented">
            <button className={mode === "solo" ? "active" : ""} onClick={() => setMode("solo")}>一个人的晚餐</button>
            <button className={mode === "family" ? "active" : ""} onClick={() => setMode("family")}>给家人的一餐</button>
          </div>
        </div>

        <div className="field">
          <label>展示模式</label>
          <div className="segmented">
            <button className={viewMode === "menu" ? "active" : ""} onClick={() => setViewMode("menu")}>菜单</button>
            <button className={viewMode === "cover" ? "active" : ""} onClick={() => setViewMode("cover")}>封面</button>
          </div>
        </div>

        <div className="field">
          <label>上传图片</label>
          <button className="ghost" onClick={() => fileRef.current?.click()}>选择图片（最多 5 张）</button>
          <input ref={fileRef} type="file" accept="image/*" multiple hidden onChange={onUpload} />
          <div className="thumb-row">
            {images.length === 0 ? <span className="hint">上传图片，让这顿饭更好看</span> : images.map((img) => (
              <img key={img.id} src={img.url} alt="" className="thumb" />
            ))}
          </div>
        </div>

        <div className="field">
          <label>输入这顿饭里的菜</label>
          <div className="row">
            <input value={dishInput} onChange={(e) => setDishInput(e.target.value)} placeholder="例如：西红柿炒蛋，红烧排骨，青菜豆腐汤" />
            <button onClick={addDishToMenu}>添加</button>
          </div>
          <div className="hint">可一次输入多道菜，用逗号、顿号、斜杠或换行分开。</div>
        </div>

        <div className="field">
          <label>菜名风格</label>
          <div className="segmented">
            <button className={selectedStyle === "home" ? "active" : ""} onClick={() => setSelectedStyle("home")}>家常版</button>
            <button className={selectedStyle === "menu" ? "active" : ""} onClick={() => setSelectedStyle("menu")}>菜单版</button>
            <button className={selectedStyle === "social" ? "active" : ""} onClick={() => setSelectedStyle("social")}>表达版</button>
          </div>
        </div>

        <div className="field">
          <label>已添加菜品（可编辑）</label>
          {menuDishes.length === 0 ? (
            <div className="empty-box">添加菜名开始生成菜单</div>
          ) : (
            <div className="dish-list">
              {menuDishes.map((dish) => (
                <div className="dish-item" key={dish.id}>
                  <input value={dish.raw} onChange={(e) => updateDish(dish.id, e.target.value)} />
                  <button className="danger" onClick={() => removeDish(dish.id)}>删除</button>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="field">
          <label>补充一句话（可选）</label>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder={mode === "solo" ? "例如：下班后给自己做的一顿" : "例如：今天一家人都在，想吃得热一点"} />
        </div>

        <div className="row stack-mobile">
          <button onClick={saveCurrentMenu}>保存这份菜单</button>
          <button className="ghost" disabled={isExporting} onClick={exportImage}>{isExporting ? "正在导出..." : "导出 PNG"}</button>
        </div>
        <div className="hint">菜单会保存在当前浏览器，不需要登录。{saveMessage && <span className="success"> {saveMessage}</span>}</div>

        <div className="field">
          <label>历史菜单</label>
          <div className="history">
            {history.length === 0 ? (
              <div className="empty-box">还没有保存的菜单</div>
            ) : history.map((item) => (
              <div className="history-item" key={item.id}>
                <div>
                  <div className="history-title">{item.date} · {item.mode === "solo" ? "一个人" : "家庭"}</div>
                  <div className="hint">{(item.dishes || []).map((d) => d.raw).join("、")}</div>
                </div>
                <div className="row small-gap">
                  <button className="ghost small" onClick={() => loadSavedMenu(item)}>加载</button>
                  <button className="danger small" onClick={() => deleteSavedMenu(item.id)}>删除</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="preview-wrap">
        <div className="preview-stage">
          <div ref={previewRef} className="poster-scale" style={{ width: 1080, height: 1350, transform: "scale(0.38)", transformOrigin: "top center" }}>
            {viewMode === "cover" ? (
              <div className="poster poster-cover">
                <div>
                  <div className="poster-kicker">{coverSub}</div>
                  <div className="poster-cover-title">{coverTitle}</div>
                  <div className="poster-desc">{generatedDescription}</div>
                </div>
                <div className="poster-date">{todayText()}</div>
              </div>
            ) : mode === "solo" ? (
              <div className="poster poster-solo">
                <div className="poster-kicker">一个人的晚餐</div>
                <div className="image-frame large">
                  {images[0] ? <img src={images[0].url} alt="" /> : <div className="image-placeholder">上传 1 张菜品图片</div>}
                </div>
                <div className="poster-title">{menuLines[0] || "添加菜名开始生成菜单"}</div>
                <div className="poster-desc">{generatedDescription}</div>
                <div className="poster-date">{todayText()}</div>
              </div>
            ) : (
              <div className="poster poster-family">
                <div className="poster-kicker">今晚吃什么</div>
                <div className="family-grid">
                  {images.length === 0 ? (
                    <div className="image-placeholder full">上传 2–5 张菜品图片</div>
                  ) : images.slice(0, 4).map((img) => (
                    <div key={img.id} className="image-frame">
                      <img src={img.url} alt="" />
                    </div>
                  ))}
                </div>
                <div className="poster-title center">一桌家常</div>
                <div className="menu-list">
                  {(menuLines.length ? menuLines : ["添加菜名开始生成菜单"]).slice(0, 6).map((line, i) => (
                    <div key={i}>{line}</div>
                  ))}
                </div>
                <div className="poster-desc center">{generatedDescription}</div>
                <div className="poster-date center">{todayText()}</div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
