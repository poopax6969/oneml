import React, { useEffect, useMemo, useState } from "react";
import { Link, NavLink, Route, Routes, useNavigate } from "react-router-dom";
import { currency, fetchMeta, pourCost, searchProducts } from "./lib/api";

const Shell = ({ children }) => (
  <div className="min-h-screen">
    <header className="sticky top-0 z-10 border-b bg-white/90 backdrop-blur">
      <div className="mx-auto max-w-6xl flex items-center gap-6 px-4 py-3">
        <div className="text-xl font-bold" style={{ color: "#5a0f38" }}>PourCost</div>
        <nav className="flex gap-4 text-sm">
          <NavLink to="/" className={({isActive})=>isActive?"text-brand-primary font-semibold":"text-stone-600 hover:text-brand-primary"}>Home</NavLink>
          <NavLink to="/create" className={({isActive})=>isActive?"text-brand-primary font-semibold":"text-stone-600 hover:text-brand-primary"}>Create a cocktail</NavLink>
          <NavLink to="/library" className={({isActive})=>isActive?"text-brand-primary font-semibold":"text-stone-600 hover:text-brand-primary"}>Library</NavLink>
          <NavLink to="/recipes" className={({isActive})=>isActive?"text-brand-primary font-semibold":"text-stone-600 hover:text-brand-primary"}>Recipes</NavLink>
        </nav>
      </div>
    </header>
    <main className="mx-auto max-w-6xl p-4">{children}</main>
  </div>
);

export default function App() {
  return (
    <Shell>
      <Routes>
        <Route path="/" element={<Home/>} />
        <Route path="/create" element={<CreateCocktail/>} />
        <Route path="/library/*" element={<Library/>} />
        <Route path="/recipes" element={<Recipes/>} />
      </Routes>
    </Shell>
  );
}

function Home(){
  return (
    <div className="grid md:grid-cols-3 gap-6">
      <Card title="Create a cocktail">
        <p className="text-sm text-stone-600 mb-3">Build, price and margin-check drinks using live bottle prices & sizes.</p>
        <Link to="/create" className="btn btn-primary">Start building</Link>
      </Card>
      <Card title="Library">
        <p className="text-sm text-stone-600 mb-3">Browse Spirits, Liqueurs, Amari, Vermouths and more. Gin by region.</p>
        <Link to="/library" className="btn">Open Library</Link>
      </Card>
      <Card title="Recipes">
        <p className="text-sm text-stone-600 mb-3">Store specs and see real-time costings.</p>
        <Link to="/recipes" className="btn">View recipes</Link>
      </Card>
    </div>
  );
}

function Card({title, children}){
  return (
    <div className="card">
      <div className="card-hdr">{title} <span className="trim">•</span></div>
      <div className="p-4">{children}</div>
    </div>
  );
}

// ---------- Create Cocktail ----------
function CreateCocktail(){
  const [meta, setMeta] = useState({ types: [], origins: [], groups: {} });
  const [lines, setLines] = useState([]); // { product, ml, price, size, id, type }
  const [showPerLine, setShowPerLine] = useState(()=>localStorage.getItem("showPerLine")!=="false");
  const [sell, setSell] = useState(26);

  useEffect(()=>{ fetchMeta().then(setMeta); },[]);
  useEffect(()=>{ localStorage.setItem("showPerLine", String(showPerLine)); },[showPerLine]);

  const cost = useMemo(()=> lines.reduce((a,l)=> a + pourCost({ price:l.price, size:l.size, ml:l.ml }), 0), [lines]);
  const gpPct = useMemo(()=> sell>0 ? ((sell - cost)/sell)*100 : 0, [sell,cost]);
  const gpVal = useMemo(()=> sell - cost, [sell,cost]);

  const addEmptyRow = () => setLines([...lines, { key:crypto.randomUUID(), product:null, id:null, ml:30, price:0, size:0 }]);
  const removeRow = (key) => setLines(lines.filter(l=>l.key!==key));

  return (
    <div className="grid lg:grid-cols-3 gap-6">
      <div className="lg:col-span-2 card">
        <div className="card-hdr">Cocktail <span className="trim">Ingredients</span></div>
        <div className="p-4 space-y-3">
          {lines.map((l)=> (
            <IngredientRow key={l.key} row={l} onChange={(row)=>setLines(lines.map(x=>x.key===row.key?row:x))} onRemove={()=>removeRow(l.key)} />
          ))}
          <div className="flex items-center justify-between">
            <button className="btn" onClick={addEmptyRow}>+ Add ingredient</button>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={showPerLine} onChange={e=>setShowPerLine(e.target.checked)}/> Show pour cost per line</label>
          </div>
        </div>
      </div>

      <div className="card h-max">
        <div className="card-hdr">Costing <span className="trim">& Profit</span></div>
        <div className="p-4 space-y-3">
          <Row label="Total pour cost">{currency(cost)}</Row>
          <Row label="Selling price">
            <input className="input" type="number" value={sell} onChange={e=>setSell(Number(e.target.value||0))}/>
          </Row>
          <Row label="Gross profit %">
            <GPBadge pct={gpPct}/>
          </Row>
          <Row label="Gross profit $">{currency(gpVal)}</Row>
        </div>
      </div>
    </div>
  );
}

function Row({label, children}){
  return (
    <div>
      <div className="label mb-1">{label}</div>
      <div className="flex items-center justify-between gap-3">
        <div className="text-lg font-semibold">{children}</div>
      </div>
    </div>
  );
}

function GPBadge({ pct }){
  const cls = useMemo(()=> {
    const p = pct || 0;
    if (p >= 85) return "gp-supergreen";
    if (p >= 80) return "gp-brightgreen";
    if (p >= 77) return "gp-lightgreen";
    if (p >= 75) return "gp-mutedgreen";
    if (p >= 70) return "gp-mutedorange";
    if (p >= 65) return "gp-darkorange";
    return "gp-red";
  }, [pct]);
  return (
    <span className={`pill ${cls}`}>{pct>0?pct.toFixed(2):"0.00"}%</span>
  );
}

function IngredientRow({ row, onChange, onRemove }){
  const [mode, setMode] = useState("pick"); // pick → choose group, search → typeahead
  const [query, setQuery] = useState("");
  const [group, setGroup] = useState("");
  const [options, setOptions] = useState([]);

  useEffect(()=>{
    if (mode === "search") {
      const controller = new AbortController();
      (async()=>{
        const items = await searchProducts({ q: query, limit: 20 });
        setOptions(items);
      })();
      return ()=>controller.abort();
    }
  },[mode, query]);

  useEffect(()=>{ // load group list
    if (group) searchProducts({ group, limit: 25 }).then(setOptions);
  },[group]);

  const selectProduct = (p) => {
    onChange({ ...row, product: p.Product, id: p.id, price: Number(p.Price), size: Number(p.Size), type: p.Type });
    setMode("pick");
    setQuery("");
    setGroup("");
  };

  const cost = pourCost({ price: row.price, size: row.size, ml: row.ml });

  return (
    <div className="grid grid-cols-12 gap-3 items-start">
      <div className="col-span-6">
        <div className="label mb-1">Ingredient</div>
        {(!row.product && mode==="pick") && (
          <div className="flex gap-2">
            {Object.keys(GROUPS).map((g)=> (
              <button key={g} className="pill hover:bg-stone-50" onClick={()=>setGroup(g)}>{g}</button>
            ))}
            <button className="pill" onDoubleClick={()=>setMode("search")} title="Double-click to type">Type to search</button>
          </div>
        )}

        {(mode==="search" || row.product) && (
          <div className="space-y-2">
            <input className="input" placeholder="Search products…" value={query} onChange={e=>{ setQuery(e.target.value); setMode("search"); }} />
            {options.length>0 && (
              <div className="max-h-56 overflow-auto border rounded-xl">
                {options.map((o)=> (
                  <button key={o.id} onClick={()=>selectProduct(o)} className="w-full text-left px-3 py-2 hover:bg-stone-50">
                    <div className="font-medium">{o.Product}</div>
                    <div className="text-xs text-stone-500">{o.Type} • {o.Size} mL • {currency(o.Price)}</div>
                  </button>
                ))}
              </div>
            )}
            {row.product && (
              <div className="text-sm text-stone-700">Selected: <span className="font-semibold">{row.product}</span> <button className="text-stone-500 ml-2 underline" onClick={()=>onChange({ ...row, product:null, id:null, price:0, size:0 })}>change</button></div>
            )}
          </div>
        )}
      </div>

      <div className="col-span-3">
        <div className="label mb-1">mL</div>
        <input className="input" type="number" value={row.ml} onChange={e=>onChange({ ...row, ml: Number(e.target.value||0) })} />
      </div>

      <div className="col-span-3">
        <div className="label mb-1">Pour cost</div>
        <div className="text-lg font-semibold">
          {cost>0 ? currency(cost) : "—"}
        </div>
      </div>

      <div className="col-span-12 flex justify-between items-center">
        <div className="text-xs text-stone-500">Price: {row.price?currency(row.price):"—"} • Size: {row.size||"—"} mL</div>
        <button className="text-stone-500 hover:text-red-600" onClick={onRemove}>Remove</button>
      </div>
    </div>
  );
}

const GROUPS = {
  Spirits: true,
  Liqueurs: true,
  Amari: true,
  Vermouths: true,
  Citrus: true,
  Juice: true,
  Syrup: true,
};

// ---------- Library ----------
function Library(){
  const [meta, setMeta] = useState({ types: [], groups: {} });
  const [view, setView] = useState("Spirits");
  const [type, setType] = useState("Gin");
  const [region, setRegion] = useState("All");
  const [items, setItems] = useState([]);
  const regions = ["All","Australia","UK","USA","Japan","Europe","Scandinavia","Italy","France"];

  useEffect(()=>{ fetchMeta().then(setMeta); },[]);
  useEffect(()=>{
    if (view === "Spirits") {
      searchProducts({ type }).then(setItems);
    } else if (view !== "Spirits") {
      searchProducts({ group: view }).then(setItems);
    }
  }, [view, type]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap gap-2">
        {Object.keys(GROUPS).map(g => (
          <button key={g} className={`pill ${view===g?"bg-stone-100":''}`} onClick={()=>setView(g)}>{g}</button>
        ))}
      </div>

      {view === "Spirits" && (
        <div className="card">
          <div className="card-hdr">Spirits <span className="trim">Directory</span></div>
          <div className="p-4 space-y-3">
            <div className="flex flex-wrap gap-2 items-center">
              {"Gin Vodka Rum Scotch Whiskey Tequila Bourbon Rye".split(" ").map(t => (
                <button key={t} className={`pill ${type===t?"bg-stone-100":''}`} onClick={()=>setType(t)}>{t}</button>
              ))}
            </div>
            {type === "Gin" && (
              <div className="flex gap-2 items-center">
                <span className="label">Region</span>
                {regions.map(r => (
                  <button key={r} className={`pill ${region===r?"bg-stone-100":''}`} onClick={()=>setRegion(r)}>{r}</button>
                ))}
              </div>
            )}
            <ProductTable items={items.filter(i=> region==="All" || (i.origin||"").includes(region))} />
          </div>
        </div>
      )}

      {view !== "Spirits" && (
        <div className="card">
          <div className="card-hdr">{view}</div>
          <div className="p-4">
            <ProductTable items={items} />
          </div>
        </div>
      )}
    </div>
  );
}

function ProductTable({ items }){
  return (
    <div className="overflow-auto rounded-xl border">
      <table className="min-w-full text-sm">
        <thead className="bg-stone-50 text-stone-600">
          <tr>
            <th className="text-left p-2">Product</th>
            <th className="text-left p-2">Type</th>
            <th className="text-right p-2">Price</th>
            <th className="text-right p-2">Size</th>
            <th className="text-left p-2">Origin</th>
          </tr>
        </thead>
        <tbody>
          {items.map(r => (
            <tr key={r.id} className="border-t">
              <td className="p-2">{r.Product}</td>
              <td className="p-2">{r.Type}</td>
              <td className="p-2 text-right">{currency(r.Price)}</td>
              <td className="p-2 text-right">{r.Size}</td>
              <td className="p-2">{r.origin || "—"}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Recipes(){
  return (
    <div className="card">
      <div className="card-hdr">Recipes</div>
      <div className="p-4 text-sm text-stone-600">Bring your own or extend later (kept simple here).</div>
    </div>
  );
}
