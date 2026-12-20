"use client";

import React, { useMemo, useState } from "react";
import Link from "next/link";
import {
  BarChart3,
  Boxes,
  FolderTree,
  Globe,
  LayoutDashboard,
  Package,
  Plus,
  RotateCcw,
  ShoppingBag,
  Trash2,
  Users,
  AlertTriangle,
  ArrowLeft,
} from "lucide-react";
import { usePackage } from "@/components/shared/providers/PlatformProvider";
import { PackageBlockedNotice } from "@/components/shared/PackageBlockedNotice";
import { useLocalStorage } from "@/hooks/useLocalStorage";
import {
  DEMO_MONTHLY_SALES,
  createInitialAdminDemoState,
  type AdminDemoCategory,
  type AdminDemoOrder,
  type AdminDemoProduct,
  type AdminDemoState,
  type DemoOrderStatus,
} from "@/data/adminDemoSeed";
import { cn, formatINR } from "@/lib/utils";

type AdminTab =
  | "overview"
  | "products"
  | "categories"
  | "inventory"
  | "orders"
  | "customers"
  | "analytics"
  | "website";

const ADMIN_STORAGE_KEY = "ddo_demo_admin_v1";

const ORDER_STATUSES: DemoOrderStatus[] = [
  "Pending",
  "Confirmed",
  "Shipped",
  "Delivered",
  "Cancelled",
];

export function AdminDemoDashboard() {
  const { packageType, isDemoMode } = usePackage();
  const [activeTab, setActiveTab] = useState<AdminTab>("overview");
  const initialSeed = useMemo(() => createInitialAdminDemoState(), []);
  const [state, setState] = useLocalStorage<AdminDemoState>(ADMIN_STORAGE_KEY, initialSeed);

  // Forms & filters
  const [newProductName, setNewProductName] = useState("");
  const [newProductCategory, setNewProductCategory] = useState("Designer Lehengas");
  const [newProductPrice, setNewProductPrice] = useState("32000");
  const [newProductStock, setNewProductStock] = useState("10");
  const [editingProductId, setEditingProductId] = useState<string | null>(null);

  const [newCategoryTitle, setNewCategoryTitle] = useState("");
  const [inventoryFilter, setInventoryFilter] = useState<"all" | "available" | "low" | "out">("all");
  const [orderStatusFilter, setOrderStatusFilter] = useState<DemoOrderStatus | "All">("All");
  const [selectedOrder, setSelectedOrder] = useState<AdminDemoOrder | null>(null);
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(null);
  const [websiteSavedNotice, setWebsiteSavedNotice] = useState(false);

  const metrics = useMemo(() => {
    const activeOrders = state.orders.filter((o) => o.status !== "Cancelled");
    const totalRevenue = activeOrders.reduce((s, o) => s + o.totalAmount, 0);
    const pendingOrders = state.orders.filter((o) => o.status === "Pending").length;
    const lowStockProducts = state.products.filter((p) => p.stock > 0 && p.stock <= 5).length;
    const outOfStockProducts = state.products.filter((p) => p.stock === 0).length;
    return {
      totalProducts: state.products.length,
      totalOrders: state.orders.length,
      totalCustomers: state.customers.length,
      totalRevenue,
      pendingOrders,
      lowStockProducts,
      outOfStockProducts,
    };
  }, [state]);

  // Guard: Restrict if not Demo Mode + Advanced Package
  if (!isDemoMode || packageType !== "advanced") {
    return (
      <div className="mx-auto max-w-[1440px] px-4 py-12 sm:px-6 lg:px-12">
        <PackageBlockedNotice
          requiredPackage="advanced"
          featureTitle="Admin Dashboard Preview"
          description="The interactive admin dashboard—including product CRUD, inventory management, order tracking, customer management, and sales analytics—is exclusive to the Advanced package."
        />
      </div>
    );
  }

  const handleResetDemoData = () => {
    const fresh = createInitialAdminDemoState();
    setState(fresh);
    setSelectedOrder(null);
    setSelectedCustomerId(null);
    setEditingProductId(null);
    try {
      window.localStorage.removeItem(ADMIN_STORAGE_KEY);
    } catch {
      // Ignore
    }
  };

  const handleAddOrSaveProduct = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newProductName.trim();
    if (!trimmed) return;
    const price = Math.max(100, Number(newProductPrice) || 15000);
    const stock = Math.max(0, Number(newProductStock) || 0);

    if (editingProductId) {
      setState((prev) => ({
        ...prev,
        products: prev.products.map((p) =>
          p.id === editingProductId
            ? { ...p, name: trimmed, category: newProductCategory, price, stock }
            : p
        ),
      }));
      setEditingProductId(null);
    } else {
      const nextProd: AdminDemoProduct = {
        id: `demo-prod-${Date.now()}`,
        code: `DEMO-${Math.floor(100 + Math.random() * 900)}`,
        name: trimmed,
        category: newProductCategory,
        price,
        stock,
        active: true,
        image: "/images/products/prod-burgundy-lehenga-1.jpg",
        sizes: ["S", "M", "L", "XL"],
        colors: ["Royal Burgundy", "Champagne Gold"],
      };
      setState((prev) => ({ ...prev, products: [nextProd, ...prev.products] }));
    }

    setNewProductName("");
    setNewProductPrice("32000");
    setNewProductStock("10");
  };

  const handleAddCategory = (e: React.FormEvent) => {
    e.preventDefault();
    const title = newCategoryTitle.trim();
    if (!title) return;
    const nextCat: AdminDemoCategory = {
      id: `demo-cat-${Date.now()}`,
      slug: title.toLowerCase().replace(/[^a-z0-9]+/g, "-"),
      title,
      image: "/images/categories/cat-festive.jpg",
      active: true,
    };
    setState((prev) => ({ ...prev, categories: [...prev.categories, nextCat] }));
    setNewCategoryTitle("");
  };

  const navItems: Array<{ id: AdminTab; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: "overview", label: "Dashboard", icon: LayoutDashboard },
    { id: "products", label: "Products", icon: Package },
    { id: "categories", label: "Categories", icon: FolderTree },
    { id: "inventory", label: "Inventory", icon: Boxes },
    { id: "orders", label: "Orders", icon: ShoppingBag },
    { id: "customers", label: "Customers", icon: Users },
    { id: "analytics", label: "Sales Analytics", icon: BarChart3 },
    { id: "website", label: "Website CMS", icon: Globe },
  ];

  const maxMonthlyRevenue = Math.max(...DEMO_MONTHLY_SALES.map((m) => m.revenue));

  return (
    <div className="min-h-[80vh] bg-ivory/60 pb-24">
      {/* Interactive Demo Banner */}
      <div className="border-b border-gold/35 bg-charcoal px-4 py-2.5 text-ivory sm:px-6 lg:px-10">
        <div className="mx-auto flex max-w-[1440px] flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 text-gold-light" aria-hidden="true" />
            <span>
              <strong>Interactive Demo Preview (Simulated Sample Data):</strong> Changes save locally in your browser. No real payments or live store mutations occur.
            </span>
          </div>
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              data-testid="admin-reset-demo-data"
              onClick={handleResetDemoData}
              className="inline-flex cursor-pointer items-center gap-1.5 border border-gold/50 px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-gold-light hover:bg-gold hover:text-charcoal"
            >
              <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Reset Demo Data</span>
            </button>
            <Link
              href="/"
              className="inline-flex items-center gap-1.5 bg-burgundy px-3 py-1 text-[11px] font-medium uppercase tracking-wider text-ivory hover:bg-deep-burgundy"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Back to Storefront</span>
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto grid max-w-[1440px] gap-6 px-4 py-8 sm:px-6 lg:grid-cols-12 lg:px-10">
        {/* Sidebar Navigation */}
        <aside aria-label="Admin Demo Sidebar" className="lg:col-span-3">
          <div className="border border-gold/30 bg-white p-4">
            <p className="px-2 text-[10px] font-semibold uppercase tracking-[0.22em] text-burgundy">
              Advanced Suite Demo
            </p>
            <h1 className="mt-1 px-2 font-display text-xl text-charcoal">Admin Console</h1>
            <nav className="mt-4 flex flex-wrap gap-1.5 lg:flex-col">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    data-testid={`admin-tab-${item.id}`}
                    onClick={() => setActiveTab(item.id)}
                    className={cn(
                      "flex cursor-pointer items-center gap-2.5 px-3 py-2.5 text-left text-xs font-medium uppercase tracking-[0.14em] transition-colors",
                      active
                        ? "bg-burgundy text-ivory"
                        : "text-charcoal hover:bg-ivory-muted hover:text-burgundy"
                    )}
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </nav>
          </div>
        </aside>

        {/* Main Workspace */}
        <div className="space-y-6 lg:col-span-9">
          {/* OVERVIEW */}
          {activeTab === "overview" ? (
            <div className="space-y-6" data-testid="admin-view-overview">
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
                <div className="border border-gold/25 bg-white p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                    Total Revenue (Sample)
                  </p>
                  <p className="mt-1.5 font-display text-2xl text-charcoal">
                    {formatINR(metrics.totalRevenue)}
                  </p>
                </div>
                <div className="border border-gold/25 bg-white p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                    Total Products
                  </p>
                  <p className="mt-1.5 font-display text-2xl text-charcoal">{metrics.totalProducts}</p>
                </div>
                <div className="border border-gold/25 bg-white p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                    Total Orders
                  </p>
                  <p className="mt-1.5 font-display text-2xl text-charcoal">{metrics.totalOrders}</p>
                </div>
                <div className="border border-gold/25 bg-white p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                    Total Customers
                  </p>
                  <p className="mt-1.5 font-display text-2xl text-charcoal">
                    {metrics.totalCustomers}
                  </p>
                </div>
                <div className="border border-gold/25 bg-white p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                    Pending Orders
                  </p>
                  <p className="mt-1.5 font-display text-2xl text-burgundy">
                    {metrics.pendingOrders}
                  </p>
                </div>
                <div className="border border-gold/25 bg-white p-4">
                  <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-muted-text">
                    Low Stock Alerts
                  </p>
                  <p className="mt-1.5 font-display text-2xl text-burgundy">
                    {metrics.lowStockProducts + metrics.outOfStockProducts}
                  </p>
                </div>
              </div>

              {/* Monthly Sales Chart */}
              <div className="border border-gold/25 bg-white p-5 sm:p-6">
                <div className="flex items-center justify-between">
                  <h2 className="font-display text-lg text-charcoal">Monthly Sales Trend (Demo)</h2>
                  <span className="text-[10px] uppercase tracking-[0.18em] text-muted-text">
                    Last 6 Months
                  </span>
                </div>
                <div className="mt-6 grid grid-cols-6 items-end gap-3 h-44 border-b border-gold/20 pb-2">
                  {DEMO_MONTHLY_SALES.map((bar) => {
                    const heightPct = Math.round((bar.revenue / maxMonthlyRevenue) * 100);
                    return (
                      <div key={bar.month} className="flex h-full flex-col items-center justify-end gap-2">
                        <span className="text-[10px] font-medium text-muted-text">
                          ₹{Math.round(bar.revenue / 1000)}k
                        </span>
                        <div
                          className="w-full max-w-[44px] bg-burgundy transition-all"
                          style={{ height: `${heightPct}%` }}
                          title={`${bar.month}: ${formatINR(bar.revenue)}`}
                        />
                        <span className="text-[11px] font-semibold uppercase text-charcoal">
                          {bar.month}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Recent Orders */}
              <div className="border border-gold/25 bg-white p-5 sm:p-6">
                <h2 className="font-display text-lg text-charcoal">Recent Sample Orders</h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-gold/20 text-[10px] uppercase tracking-wider text-muted-text">
                      <tr>
                        <th className="py-2 pr-3">Order ID</th>
                        <th className="py-2 pr-3">Customer</th>
                        <th className="py-2 pr-3">Items</th>
                        <th className="py-2 pr-3">Amount</th>
                        <th className="py-2">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gold/15">
                      {state.orders.slice(0, 5).map((order) => (
                        <tr key={order.id}>
                          <td className="py-3 pr-3 font-medium text-charcoal">{order.id}</td>
                          <td className="py-3 pr-3">{order.customerName}</td>
                          <td className="py-3 pr-3 text-muted-text">{order.itemsSummary}</td>
                          <td className="py-3 pr-3 font-medium">{formatINR(order.totalAmount)}</td>
                          <td className="py-3">
                            <span className="inline-block border border-gold/40 bg-ivory px-2 py-0.5 text-[10px] font-semibold uppercase text-burgundy">
                              {order.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {/* PRODUCTS CRUD */}
          {activeTab === "products" ? (
            <div className="space-y-6" data-testid="admin-view-products">
              <form
                onSubmit={handleAddOrSaveProduct}
                className="border border-gold/25 bg-white p-5 sm:p-6"
              >
                <h2 className="font-display text-lg text-charcoal">
                  {editingProductId ? "Edit Product (Demo)" : "Add New Product (Demo)"}
                </h2>
                <div className="mt-4 grid gap-3 sm:grid-cols-4">
                  <input
                    type="text"
                    required
                    aria-label="Product name"
                    value={newProductName}
                    onChange={(e) => setNewProductName(e.target.value)}
                    placeholder="Product Name *"
                    className="h-10 border border-charcoal/20 px-3 text-xs sm:col-span-2 focus:border-burgundy focus:outline-none"
                  />
                  <select
                    aria-label="Product category"
                    value={newProductCategory}
                    onChange={(e) => setNewProductCategory(e.target.value)}
                    className="h-10 border border-charcoal/20 px-3 text-xs focus:border-burgundy focus:outline-none"
                  >
                    {state.categories.map((c) => (
                      <option key={c.id} value={c.title}>
                        {c.title}
                      </option>
                    ))}
                  </select>
                  <div className="grid grid-cols-2 gap-2">
                    <input
                      type="number"
                      min={100}
                      aria-label="Price INR"
                      value={newProductPrice}
                      onChange={(e) => setNewProductPrice(e.target.value)}
                      placeholder="Price"
                      className="h-10 border border-charcoal/20 px-2.5 text-xs focus:border-burgundy focus:outline-none"
                    />
                    <input
                      type="number"
                      min={0}
                      aria-label="Stock quantity"
                      value={newProductStock}
                      onChange={(e) => setNewProductStock(e.target.value)}
                      placeholder="Stock"
                      className="h-10 border border-charcoal/20 px-2.5 text-xs focus:border-burgundy focus:outline-none"
                    />
                  </div>
                </div>
                <div className="mt-3 flex gap-2">
                  <button
                    type="submit"
                    data-testid="admin-add-product-btn"
                    className="inline-flex cursor-pointer items-center gap-1.5 bg-burgundy px-5 py-2.5 text-xs font-medium uppercase tracking-wider text-ivory hover:bg-deep-burgundy"
                  >
                    <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{editingProductId ? "Save Product" : "Add Product"}</span>
                  </button>
                  {editingProductId ? (
                    <button
                      type="button"
                      onClick={() => {
                        setEditingProductId(null);
                        setNewProductName("");
                      }}
                      className="cursor-pointer border border-charcoal/25 px-4 py-2.5 text-xs uppercase text-charcoal"
                    >
                      Cancel
                    </button>
                  ) : null}
                </div>
              </form>

              <div className="border border-gold/25 bg-white p-5">
                <h2 className="font-display text-lg text-charcoal">
                  Product Catalogue ({state.products.length})
                </h2>
                <div className="mt-4 overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b border-gold/20 text-[10px] uppercase tracking-wider text-muted-text">
                      <tr>
                        <th className="py-2 pr-3">Product</th>
                        <th className="py-2 pr-3">Category</th>
                        <th className="py-2 pr-3">Price</th>
                        <th className="py-2 pr-3">Stock</th>
                        <th className="py-2 pr-3">Status</th>
                        <th className="py-2 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-gold/15">
                      {state.products.map((p) => (
                        <tr key={p.id}>
                          <td className="py-3 pr-3 font-medium text-charcoal">
                            <div>{p.name}</div>
                            <div className="text-[10px] text-muted-text">{p.code}</div>
                          </td>
                          <td className="py-3 pr-3 text-muted-text">{p.category}</td>
                          <td className="py-3 pr-3">{formatINR(p.price)}</td>
                          <td className="py-3 pr-3">{p.stock}</td>
                          <td className="py-3 pr-3">
                            <button
                              type="button"
                              onClick={() =>
                                setState((prev) => ({
                                  ...prev,
                                  products: prev.products.map((item) =>
                                    item.id === p.id ? { ...item, active: !item.active } : item
                                  ),
                                }))
                              }
                              className={cn(
                                "cursor-pointer px-2 py-0.5 text-[10px] font-semibold uppercase",
                                p.active
                                  ? "bg-emerald-50 text-emerald-800"
                                  : "bg-stone-100 text-stone-600"
                              )}
                            >
                              {p.active ? "Active" : "Paused"}
                            </button>
                          </td>
                          <td className="py-3 text-right">
                            <div className="inline-flex gap-2">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingProductId(p.id);
                                  setNewProductName(p.name);
                                  setNewProductCategory(p.category);
                                  setNewProductPrice(String(p.price));
                                  setNewProductStock(String(p.stock));
                                }}
                                className="cursor-pointer text-[11px] font-medium text-burgundy hover:underline"
                              >
                                Edit
                              </button>
                              <button
                                type="button"
                                aria-label={`Delete ${p.name}`}
                                onClick={() =>
                                  setState((prev) => ({
                                    ...prev,
                                    products: prev.products.filter((item) => item.id !== p.id),
                                  }))
                                }
                                className="cursor-pointer text-muted-text hover:text-red-700"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          ) : null}

          {/* CATEGORIES */}
          {activeTab === "categories" ? (
            <div className="space-y-6" data-testid="admin-view-categories">
              <form
                onSubmit={handleAddCategory}
                className="flex flex-wrap gap-3 border border-gold/25 bg-white p-5"
              >
                <input
                  type="text"
                  required
                  aria-label="New category name"
                  value={newCategoryTitle}
                  onChange={(e) => setNewCategoryTitle(e.target.value)}
                  placeholder="New Category Title (e.g. Bridal Dupattas)"
                  className="h-10 flex-1 border border-charcoal/20 px-3 text-xs focus:border-burgundy focus:outline-none"
                />
                <button
                  type="submit"
                  className="inline-flex cursor-pointer items-center gap-1.5 bg-burgundy px-5 py-2.5 text-xs font-medium uppercase tracking-wider text-ivory hover:bg-deep-burgundy"
                >
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Add Category</span>
                </button>
              </form>

              <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {state.categories.map((cat) => (
                  <div
                    key={cat.id}
                    className="flex items-center justify-between border border-gold/25 bg-white p-4"
                  >
                    <div>
                      <p className="font-display text-base text-charcoal">{cat.title}</p>
                      <p className="text-[10px] text-muted-text">/{cat.slug}</p>
                    </div>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            categories: prev.categories.map((c) =>
                              c.id === cat.id ? { ...c, active: !c.active } : c
                            ),
                          }))
                        }
                        className={cn(
                          "cursor-pointer px-2 py-0.5 text-[10px] font-semibold uppercase",
                          cat.active
                            ? "bg-emerald-50 text-emerald-800"
                            : "bg-stone-100 text-stone-600"
                        )}
                      >
                        {cat.active ? "Active" : "Hidden"}
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete category ${cat.title}`}
                        onClick={() =>
                          setState((prev) => ({
                            ...prev,
                            categories: prev.categories.filter((c) => c.id !== cat.id),
                          }))
                        }
                        className="cursor-pointer text-muted-text hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : null}

          {/* INVENTORY */}
          {activeTab === "inventory" ? (
            <div className="space-y-4 border border-gold/25 bg-white p-5 sm:p-6" data-testid="admin-view-inventory">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg text-charcoal">Inventory Control (Demo)</h2>
                <div className="flex flex-wrap gap-1.5">
                  {(
                    [
                      { id: "all", label: "All" },
                      { id: "available", label: "In Stock (>5)" },
                      { id: "low", label: "Low Stock (1–5)" },
                      { id: "out", label: "Out of Stock (0)" },
                    ] as const
                  ).map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setInventoryFilter(f.id)}
                      className={cn(
                        "cursor-pointer border px-3 py-1 text-[10px] font-semibold uppercase tracking-wider",
                        inventoryFilter === f.id
                          ? "border-burgundy bg-burgundy text-ivory"
                          : "border-charcoal/20 text-charcoal"
                      )}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="divide-y divide-gold/15">
                {state.products
                  .filter((p) => {
                    if (inventoryFilter === "available") return p.stock > 5;
                    if (inventoryFilter === "low") return p.stock > 0 && p.stock <= 5;
                    if (inventoryFilter === "out") return p.stock === 0;
                    return true;
                  })
                  .map((p) => (
                    <div
                      key={p.id}
                      className="flex flex-wrap items-center justify-between gap-3 py-3 text-xs"
                    >
                      <div>
                        <p className="font-medium text-charcoal">{p.name}</p>
                        <p className="text-[10px] text-muted-text">
                          {p.code} · {p.category}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <span
                          className={cn(
                            "px-2 py-0.5 text-[10px] font-semibold uppercase",
                            p.stock === 0
                              ? "bg-red-50 text-red-700"
                              : p.stock <= 5
                                ? "bg-amber-50 text-amber-800"
                                : "bg-emerald-50 text-emerald-800"
                          )}
                        >
                          {p.stock === 0
                            ? "Out of Stock"
                            : p.stock <= 5
                              ? `Low: ${p.stock}`
                              : `Available: ${p.stock}`}
                        </span>
                        <div className="inline-flex items-center border border-charcoal/20">
                          <button
                            type="button"
                            onClick={() =>
                              setState((prev) => ({
                                ...prev,
                                products: prev.products.map((item) =>
                                  item.id === p.id
                                    ? { ...item, stock: Math.max(0, item.stock - 1) }
                                    : item
                                ),
                              }))
                            }
                            className="cursor-pointer px-2.5 py-1 hover:bg-ivory-muted"
                          >
                            -
                          </button>
                          <span className="min-w-8 text-center font-medium">{p.stock}</span>
                          <button
                            type="button"
                            onClick={() =>
                              setState((prev) => ({
                                ...prev,
                                products: prev.products.map((item) =>
                                  item.id === p.id ? { ...item, stock: item.stock + 1 } : item
                                ),
                              }))
                            }
                            className="cursor-pointer px-2.5 py-1 hover:bg-ivory-muted"
                          >
                            +
                          </button>
                        </div>
                      </div>
                    </div>
                  ))}
              </div>
            </div>
          ) : null}

          {/* ORDERS */}
          {activeTab === "orders" ? (
            <div className="space-y-4 border border-gold/25 bg-white p-5 sm:p-6" data-testid="admin-view-orders">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 className="font-display text-lg text-charcoal">Order Management (Demo)</h2>
                <div className="flex flex-wrap gap-1.5">
                  {(["All", ...ORDER_STATUSES] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setOrderStatusFilter(st)}
                      className={cn(
                        "cursor-pointer border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider",
                        orderStatusFilter === st
                          ? "border-burgundy bg-burgundy text-ivory"
                          : "border-charcoal/20 text-charcoal"
                      )}
                    >
                      {st}
                    </button>
                  ))}
                </div>
              </div>

              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-gold/20 text-[10px] uppercase tracking-wider text-muted-text">
                    <tr>
                      <th className="py-2 pr-3">Order</th>
                      <th className="py-2 pr-3">Customer</th>
                      <th className="py-2 pr-3">Total</th>
                      <th className="py-2 pr-3">Update Status</th>
                      <th className="py-2 text-right">Details</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-gold/15">
                    {state.orders
                      .filter((o) => orderStatusFilter === "All" || o.status === orderStatusFilter)
                      .map((order) => (
                        <tr key={order.id}>
                          <td className="py-3 pr-3 font-medium text-charcoal">
                            <div>{order.id}</div>
                            <div className="text-[10px] text-muted-text">{order.date}</div>
                          </td>
                          <td className="py-3 pr-3">
                            <div>{order.customerName}</div>
                            <div className="text-[10px] text-muted-text">{order.city}</div>
                          </td>
                          <td className="py-3 pr-3 font-medium">{formatINR(order.totalAmount)}</td>
                          <td className="py-3 pr-3">
                            <select
                              aria-label={`Order status for ${order.id}`}
                              value={order.status}
                              onChange={(e) => {
                                const nextStatus = e.target.value as DemoOrderStatus;
                                setState((prev) => ({
                                  ...prev,
                                  orders: prev.orders.map((o) =>
                                    o.id === order.id ? { ...o, status: nextStatus } : o
                                  ),
                                }));
                              }}
                              className="border border-charcoal/20 bg-ivory/40 px-2 py-1 text-xs focus:border-burgundy focus:outline-none"
                            >
                              {ORDER_STATUSES.map((s) => (
                                <option key={s} value={s}>
                                  {s}
                                </option>
                              ))}
                            </select>
                          </td>
                          <td className="py-3 text-right">
                            <button
                              type="button"
                              onClick={() => setSelectedOrder(order)}
                              className="cursor-pointer text-[11px] font-medium text-burgundy hover:underline"
                            >
                              View
                            </button>
                          </td>
                        </tr>
                      ))}
                  </tbody>
                </table>
              </div>

              {selectedOrder ? (
                <div className="border border-gold/40 bg-ivory p-4 text-xs">
                  <div className="flex items-center justify-between">
                    <p className="font-semibold text-charcoal">
                      Order Detail: {selectedOrder.id} ({selectedOrder.status})
                    </p>
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(null)}
                      className="cursor-pointer text-burgundy underline"
                    >
                      Close
                    </button>
                  </div>
                  <p className="mt-1 text-muted-text">
                    {selectedOrder.customerName} ({selectedOrder.customerEmail}) · {selectedOrder.city}
                  </p>
                  <p className="mt-1 font-medium text-charcoal">
                    Items: {selectedOrder.itemsSummary} — {formatINR(selectedOrder.totalAmount)}
                  </p>
                </div>
              ) : null}
            </div>
          ) : null}

          {/* CUSTOMERS */}
          {activeTab === "customers" ? (
            <div className="space-y-4 border border-gold/25 bg-white p-5 sm:p-6" data-testid="admin-view-customers">
              <h2 className="font-display text-lg text-charcoal">Customer Directory (Demo)</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {state.customers.map((cust) => {
                  const isOpen = selectedCustomerId === cust.id;
                  return (
                    <div key={cust.id} className="border border-gold/25 bg-ivory/40 p-4 text-xs">
                      <div className="flex items-start justify-between">
                        <div>
                          <p className="font-display text-base text-charcoal">{cust.name}</p>
                          <p className="text-muted-text">{cust.email}</p>
                          <p className="text-muted-text">
                            {cust.phone} · {cust.city}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setSelectedCustomerId(isOpen ? null : cust.id)}
                          className="cursor-pointer text-[11px] font-medium text-burgundy underline"
                        >
                          {isOpen ? "Hide History" : "Orders"}
                        </button>
                      </div>
                      <div className="mt-3 flex justify-between border-t border-gold/20 pt-2 font-medium">
                        <span>{cust.ordersCount} Orders</span>
                        <span>Lifetime: {formatINR(cust.totalSpent)}</span>
                      </div>
                      {isOpen ? (
                        <div className="mt-2 bg-white p-2.5 text-[11px] text-muted-text">
                          Sample Order Refs: {cust.recentOrders.join(", ")}
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>
            </div>
          ) : null}

          {/* ANALYTICS */}
          {activeTab === "analytics" ? (
            <div className="space-y-6" data-testid="admin-view-analytics">
              <div className="border border-gold/25 bg-white p-5 sm:p-6">
                <h2 className="font-display text-lg text-charcoal">Revenue & Order Trends (Simulated)</h2>
                <div className="mt-5 space-y-3">
                  {DEMO_MONTHLY_SALES.map((m) => {
                    const widthPct = Math.round((m.revenue / maxMonthlyRevenue) * 100);
                    return (
                      <div key={m.month} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-medium text-charcoal">
                            {m.month} 2026 ({m.orders} orders)
                          </span>
                          <span className="font-semibold text-burgundy">{formatINR(m.revenue)}</span>
                        </div>
                        <div className="h-2.5 w-full bg-ivory-muted">
                          <div className="h-full bg-burgundy" style={{ width: `${widthPct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="grid gap-6 sm:grid-cols-2">
                <div className="border border-gold/25 bg-white p-5">
                  <h3 className="font-display text-base text-charcoal">Top Performing Products (Demo)</h3>
                  <ul className="mt-3 space-y-2.5 text-xs">
                    {state.products.slice(0, 4).map((p, idx) => (
                      <li key={p.id} className="flex items-center justify-between border-b border-gold/15 pb-2">
                        <span>
                          {idx + 1}. {p.name}
                        </span>
                        <span className="font-semibold text-burgundy">{formatINR(p.price)}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="border border-gold/25 bg-white p-5">
                  <h3 className="font-display text-base text-charcoal">Category Share (Demo)</h3>
                  <ul className="mt-3 space-y-2.5 text-xs">
                    <li className="flex justify-between">
                      <span>Designer Lehengas</span>
                      <span className="font-semibold">44%</span>
                    </li>
                    <li className="flex justify-between">
                      <span>Wedding Wear</span>
                      <span className="font-semibold">26%</span>
                    </li>
                    <li className="flex justify-between">
                      <span>Sarees</span>
                      <span className="font-semibold">18%</span>
                    </li>
                    <li className="flex justify-between">
                      <span>Anarkali & Sharara</span>
                      <span className="font-semibold">12%</span>
                    </li>
                  </ul>
                </div>
              </div>
            </div>
          ) : null}

          {/* WEBSITE CMS */}
          {activeTab === "website" ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setWebsiteSavedNotice(true);
                window.setTimeout(() => setWebsiteSavedNotice(false), 2500);
              }}
              data-testid="admin-view-website"
              className="space-y-4 border border-gold/25 bg-white p-5 sm:p-6"
            >
              <h2 className="font-display text-lg text-charcoal">
                Website & Homepage Content Management (Demo)
              </h2>
              <p className="text-xs text-muted-text">
                Preview how store owners manage hero headings, announcements, and contact settings from the Advanced CMS.
              </p>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Homepage Hero Headline
                  </label>
                  <input
                    type="text"
                    value={state.website.heroTitle}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        website: { ...prev.website, heroTitle: e.target.value },
                      }))
                    }
                    className="mt-1 h-10 w-full border border-charcoal/20 px-3 text-xs focus:border-burgundy focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Promotional Banner Text
                  </label>
                  <input
                    type="text"
                    value={state.website.promoSubtext}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        website: { ...prev.website, promoSubtext: e.target.value },
                      }))
                    }
                    className="mt-1 h-10 w-full border border-charcoal/20 px-3 text-xs focus:border-burgundy focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Top Announcement Bar
                  </label>
                  <input
                    type="text"
                    value={state.website.announcementText}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        website: { ...prev.website, announcementText: e.target.value },
                      }))
                    }
                    className="mt-1 h-10 w-full border border-charcoal/20 px-3 text-xs focus:border-burgundy focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-semibold uppercase tracking-wider text-charcoal">
                    Instagram Handle
                  </label>
                  <input
                    type="text"
                    value={state.website.instagramHandle}
                    onChange={(e) =>
                      setState((prev) => ({
                        ...prev,
                        website: { ...prev.website, instagramHandle: e.target.value },
                      }))
                    }
                    className="mt-1 h-10 w-full border border-charcoal/20 px-3 text-xs focus:border-burgundy focus:outline-none"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="submit"
                  className="cursor-pointer bg-burgundy px-6 py-2.5 text-xs font-medium uppercase tracking-wider text-ivory hover:bg-deep-burgundy"
                >
                  Save Demo CMS Settings
                </button>
                {websiteSavedNotice ? (
                  <span className="text-xs font-medium text-emerald-700">
                    Saved to isolated demo storage!
                  </span>
                ) : null}
              </div>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
