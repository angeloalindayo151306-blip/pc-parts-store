import { useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { peso } from '../utils/format.js';
import {
  listAdminProducts,
  createAdminProduct,
  updateAdminProduct,
  hideAdminProduct,
  adjustAdminStock,
  listStockHistory,
} from '../api/admin.js';
import './Admin.css';

const CATEGORIES = [
  [1, 'CPU'],
  [2, 'Motherboard'],
  [3, 'RAM'],
  [4, 'GPU'],
  [5, 'Storage'],
  [6, 'PSU'],
];

const EMPTY_FORM = {
  categoryId: '3',
  name: '',
  description: '',
  price: '',
  stock: '0',
  imageUrl: '',
};

const errText = (err) => `${err.message}${err.code ? ` (${err.code})` : ''}`;

export default function Admin() {
  const { user, token } = useAuth();
  const isAdmin = user?.role === 'admin';

  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [draftQ, setDraftQ] = useState('');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState('all');
  const [reloadKey, setReloadKey] = useState(0);
  const [notice, setNotice] = useState('');

  const [form, setForm] = useState(EMPTY_FORM);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState('');

  const [stockFor, setStockFor] = useState(null);
  const [stockValue, setStockValue] = useState('');
  const [stockReason, setStockReason] = useState('');
  const [stockError, setStockError] = useState('');
  const [stockBusy, setStockBusy] = useState(false);
  const [history, setHistory] = useState([]);

  useEffect(() => {
    if (!isAdmin || !token) return undefined;
    const controller = new AbortController();
    setLoading(true);
    setError('');
    listAdminProducts(token, { q: query, status, signal: controller.signal })
      .then((data) => {
        setItems(Array.isArray(data) ? data : []);
        setLoading(false);
      })
      .catch((err) => {
        if (err.name === 'AbortError') return;
        setError(errText(err));
        setLoading(false);
      });
    return () => controller.abort();
  }, [isAdmin, token, query, status, reloadKey]);

  if (!isAdmin) {
    return (
      <main className="container page-shell adm">
        <h1>Not authorized</h1>
        <p>This area is for admin accounts only.</p>
      </main>
    );
  }

  const reload = () => setReloadKey((k) => k + 1);
  const setField = (name) => (e) => setForm((f) => ({ ...f, [name]: e.target.value }));

  const resetForm = () => {
    setForm(EMPTY_FORM);
    setEditingId(null);
    setFormError('');
  };

  const startEdit = (p) => {
    setNotice('');
    setFormError('');
    setEditingId(p.id);
    setForm({
      categoryId: String(p.category_id),
      name: p.name,
      description: p.description || '',
      price: (p.price_centavos / 100).toFixed(2),
      stock: String(p.stock),
      imageUrl: p.image_url || '',
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const submitForm = async (e) => {
    e.preventDefault();
    setFormError('');
    setNotice('');
    const name = form.name.trim();
    const pesos = Number.parseFloat(form.price);
    if (name.length < 2) return setFormError('Name must be at least 2 characters.');
    if (!Number.isFinite(pesos) || pesos < 0) return setFormError('Enter a valid price in pesos.');
    const payload = {
      categoryId: Number(form.categoryId),
      name,
      priceCentavos: Math.round(pesos * 100),
    };
    const desc = form.description.trim();
    if (desc) payload.description = desc;
    const img = form.imageUrl.trim();
    if (img) payload.imageUrl = img;

    let stock = 0;
    if (!editingId) {
      stock = Number.parseInt(form.stock, 10);
      if (!Number.isInteger(stock) || stock < 0) return setFormError('Stock must be 0 or more.');
    }

    setSaving(true);
    try {
      if (editingId) {
        await updateAdminProduct(token, editingId, payload);
        setNotice(`Updated "${name}".`);
      } else {
        await createAdminProduct(token, { ...payload, stock });
        setNotice(`Created "${name}".`);
      }
      resetForm();
      reload();
    } catch (err) {
      setFormError(errText(err));
    } finally {
      setSaving(false);
    }
  };

  const toggleActive = async (p) => {
    setNotice('');
    setError('');
    try {
      if (p.is_active) await hideAdminProduct(token, p.id);
      else await updateAdminProduct(token, p.id, { isActive: true });
      setNotice(p.is_active ? `Hid "${p.name}".` : `Showing "${p.name}" again.`);
      reload();
    } catch (err) {
      setError(errText(err));
    }
  };

  const loadHistory = (id) => {
    setHistory(null);
    listStockHistory(token, id)
      .then((d) => setHistory(Array.isArray(d) ? d : []))
      .catch((err) => {
        setHistory([]);
        setStockError(errText(err));
      });
  };

  const openStock = (p) => {
    setStockFor(p);
    setStockValue(String(p.stock));
    setStockReason('');
    setStockError('');
    loadHistory(p.id);
  };

  const submitStock = async (e) => {
    e.preventDefault();
    setStockError('');
    const newStock = Number.parseInt(stockValue, 10);
    const reason = stockReason.trim();
    if (!Number.isInteger(newStock) || newStock < 0) return setStockError('New stock must be 0 or more.');
    if (reason.length < 3) return setStockError('Reason must be at least 3 characters.');
    setStockBusy(true);
    try {
      await adjustAdminStock(token, stockFor.id, newStock, reason);
      setStockFor((s) => ({ ...s, stock: newStock }));
      setStockReason('');
      loadHistory(stockFor.id);
      reload();
    } catch (err) {
      setStockError(errText(err));
    } finally {
      setStockBusy(false);
    }
  };

  return (
    <main className="container page-shell adm">
      <h1>Admin: products</h1>

      <section className="adm-card" aria-label="Product form">
        <h2>{editingId ? 'Edit product' : 'Add product'}</h2>
        <form onSubmit={submitForm} noValidate>
          <label htmlFor="adm-name">Name</label>
          <input id="adm-name" value={form.name} onChange={setField('name')} maxLength={150} />

          <label htmlFor="adm-cat">Category</label>
          <select id="adm-cat" value={form.categoryId} onChange={setField('categoryId')}>
            {CATEGORIES.map(([id, label]) => (
              <option key={id} value={id}>{label}</option>
            ))}
          </select>

          <label htmlFor="adm-price">Price (PHP)</label>
          <input id="adm-price" inputMode="decimal" value={form.price} onChange={setField('price')} />

          <label htmlFor="adm-stock">Stock {editingId ? '(use "Stock" on the card to change)' : ''}</label>
          <input
            id="adm-stock"
            inputMode="numeric"
            value={form.stock}
            onChange={setField('stock')}
            disabled={Boolean(editingId)}
          />

          <label htmlFor="adm-desc">Description (optional)</label>
          <textarea id="adm-desc" rows={3} value={form.description} onChange={setField('description')} maxLength={2000} />

          <label htmlFor="adm-img">Image URL (optional, http/https)</label>
          <input id="adm-img" value={form.imageUrl} onChange={setField('imageUrl')} maxLength={500} />

          {formError && <p className="adm-error" role="alert">{formError}</p>}

          <div className="adm-actions">
            <button type="submit" className="adm-btn adm-primary" disabled={saving}>
              {saving ? 'Saving…' : editingId ? 'Save changes' : 'Create product'}
            </button>
            {editingId && (
              <button type="button" className="adm-btn" onClick={resetForm}>Cancel edit</button>
            )}
          </div>
        </form>
      </section>

      {notice && <p className="adm-notice" role="status">{notice}</p>}

      <section aria-label="Product list">
        <form
          className="adm-filters"
          onSubmit={(e) => {
            e.preventDefault();
            setQuery(draftQ.trim());
          }}
        >
          <input
            aria-label="Search products"
            placeholder="Search name…"
            value={draftQ}
            onChange={(e) => setDraftQ(e.target.value)}
          />
          <select aria-label="Status filter" value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="all">All</option>
            <option value="active">Active</option>
            <option value="inactive">Hidden</option>
          </select>
          <button type="submit" className="adm-btn">Search</button>
        </form>

        {loading && <p>Loading products…</p>}
        {error && <p className="adm-error" role="alert">{error}</p>}
        {!loading && !error && <p className="adm-muted">{items.length} product(s)</p>}

        <ul className="adm-list">
          {items.map((p) => (
            <li key={p.id} className={`adm-card ${p.is_active ? '' : 'adm-hidden'}`}>
              <div className="adm-row-top">
                <strong>{p.name}</strong>
                <span className="adm-tag">{p.is_active ? 'Active' : 'Hidden'}</span>
              </div>
              <div className="adm-muted">
                #{p.id} · {p.category_name} · {peso(p.price_centavos)} · stock {p.stock}
              </div>
              <div className="adm-actions">
                <button type="button" className="adm-btn" onClick={() => startEdit(p)}>Edit</button>
                <button type="button" className="adm-btn" onClick={() => openStock(p)}>Stock</button>
                <button type="button" className="adm-btn" onClick={() => toggleActive(p)}>
                  {p.is_active ? 'Hide' : 'Show'}
                </button>
              </div>
            </li>
          ))}
        </ul>
      </section>

      {stockFor && (
        <section className="adm-card adm-stock" aria-label="Stock adjustment">
          <h2>Stock: {stockFor.name}</h2>
          <p className="adm-muted">Current stock: {stockFor.stock}</p>
          <form onSubmit={submitStock} noValidate>
            <label htmlFor="adm-newstock">New stock</label>
            <input
              id="adm-newstock"
              inputMode="numeric"
              value={stockValue}
              onChange={(e) => setStockValue(e.target.value)}
            />
            <label htmlFor="adm-reason">Reason</label>
            <input
              id="adm-reason"
              value={stockReason}
              onChange={(e) => setStockReason(e.target.value)}
              maxLength={200}
            />
            {stockError && <p className="adm-error" role="alert">{stockError}</p>}
            <div className="adm-actions">
              <button type="submit" className="adm-btn adm-primary" disabled={stockBusy}>
                {stockBusy ? 'Saving…' : 'Adjust stock'}
              </button>
              <button type="button" className="adm-btn" onClick={() => setStockFor(null)}>Close</button>
            </div>
          </form>

          <h3>History</h3>
          {history === null && <p>Loading history…</p>}
          {history && history.length === 0 && <p className="adm-muted">No adjustments yet.</p>}
          <ul className="adm-history">
            {(history || []).map((h, i) => (
              <li key={`${h.created_at}-${i}`}>
                <strong>{h.previous_stock} → {h.new_stock}</strong> · {h.reason}
                <div className="adm-muted">
                  {h.actor_email || 'unknown'} · {new Date(h.created_at).toLocaleString()}
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </main>
  );
}
