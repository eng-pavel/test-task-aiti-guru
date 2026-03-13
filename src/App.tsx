import type { FormEvent } from 'react'
import { useDeferredValue, useEffect, useMemo, useState } from 'react'
import './App.css'

const API_BASE_URL = 'https://dummyjson.com'
const AUTH_STORAGE_KEY = 'aiti-guru-auth'
const SORT_STORAGE_KEY = 'aiti-guru-sort'

type Product = {
  id: number
  title: string
  price: number
  brand: string
  sku: string
  rating: number
  stock: number
}

type AuthState = {
  token: string
  username: string
}

type LoginFormState = {
  username: string
  password: string
  remember: boolean
}

type ProductFormState = {
  title: string
  price: string
  brand: string
  sku: string
}

type SortConfig = {
  key: keyof Product
  direction: 'asc' | 'desc'
}

type ToastState = {
  id: number
  message: string
}

const defaultLoginForm: LoginFormState = {
  username: '',
  password: '',
  remember: false,
}

const defaultProductForm: ProductFormState = {
  title: '',
  price: '',
  brand: '',
  sku: '',
}

const tableColumns: Array<{ key: keyof Product; label: string; sortable: boolean }> = [
  { key: 'title', label: 'Наименование', sortable: true },
  { key: 'price', label: 'Цена', sortable: true },
  { key: 'brand', label: 'Вендор', sortable: true },
  { key: 'sku', label: 'Артикул', sortable: true },
  { key: 'rating', label: 'Рейтинг', sortable: true },
  { key: 'stock', label: 'Остаток', sortable: true },
]

function readStoredAuth(): AuthState | null {
  const localAuth = window.localStorage.getItem(AUTH_STORAGE_KEY)
  const sessionAuth = window.sessionStorage.getItem(AUTH_STORAGE_KEY)
  const rawValue = localAuth ?? sessionAuth

  if (!rawValue) {
    return null
  }

  try {
    return JSON.parse(rawValue) as AuthState
  } catch {
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    return null
  }
}

function readStoredSort(): SortConfig {
  const rawValue = window.localStorage.getItem(SORT_STORAGE_KEY)

  if (!rawValue) {
    return { key: 'rating', direction: 'desc' }
  }

  try {
    return JSON.parse(rawValue) as SortConfig
  } catch {
    window.localStorage.removeItem(SORT_STORAGE_KEY)
    return { key: 'rating', direction: 'desc' }
  }
}

function compareValues(left: string | number, right: string | number) {
  if (typeof left === 'number' && typeof right === 'number') {
    return left - right
  }

  return String(left).localeCompare(String(right), 'ru', { sensitivity: 'base' })
}

function sortProducts(products: Product[], sortConfig: SortConfig) {
  return [...products].sort((left, right) => {
    const result = compareValues(left[sortConfig.key], right[sortConfig.key])
    return sortConfig.direction === 'asc' ? result : -result
  })
}

function App() {
  const [auth, setAuth] = useState<AuthState | null>(() => readStoredAuth())
  const [loginForm, setLoginForm] = useState<LoginFormState>(defaultLoginForm)
  const [loginErrors, setLoginErrors] = useState<Partial<Record<keyof LoginFormState, string>>>({})
  const [authError, setAuthError] = useState('')
  const [isAuthenticating, setIsAuthenticating] = useState(false)

  const [searchInput, setSearchInput] = useState('')
  const deferredSearch = useDeferredValue(searchInput)
  const [products, setProducts] = useState<Product[]>([])
  const [localProducts, setLocalProducts] = useState<Product[]>([])
  const [productsError, setProductsError] = useState('')
  const [isLoadingProducts, setIsLoadingProducts] = useState(false)
  const [sortConfig, setSortConfig] = useState<SortConfig>(() => readStoredSort())

  const [isModalOpen, setIsModalOpen] = useState(false)
  const [productForm, setProductForm] = useState<ProductFormState>(defaultProductForm)
  const [productFormErrors, setProductFormErrors] = useState<
    Partial<Record<keyof ProductFormState, string>>
  >({})
  const [toast, setToast] = useState<ToastState | null>(null)

  useEffect(() => {
    window.localStorage.setItem(SORT_STORAGE_KEY, JSON.stringify(sortConfig))
  }, [sortConfig])

  useEffect(() => {
    if (!auth) {
      return
    }

    const authToken = auth.token
    const controller = new AbortController()
    const search = deferredSearch.trim()
    const endpoint = search
      ? `${API_BASE_URL}/products/search?q=${encodeURIComponent(search)}&limit=20`
      : `${API_BASE_URL}/products?limit=20`

    async function loadProducts() {
      setIsLoadingProducts(true)
      setProductsError('')

      try {
        const response = await fetch(endpoint, {
          headers: {
            Authorization: `Bearer ${authToken}`,
          },
          signal: controller.signal,
        })

        const payload = await response.json()

        if (!response.ok) {
          throw new Error(payload.message || 'Не удалось загрузить товары.')
        }

        setProducts(payload.products as Product[])
      } catch (error) {
        if (error instanceof DOMException && error.name === 'AbortError') {
          return
        }

        setProductsError(
          error instanceof Error ? error.message : 'Ошибка при получении товаров.',
        )
      } finally {
        setIsLoadingProducts(false)
      }
    }

    loadProducts()

    return () => {
      controller.abort()
    }
  }, [auth, deferredSearch])

  useEffect(() => {
    if (!toast) {
      return
    }

    const timeoutId = window.setTimeout(() => {
      setToast(null)
    }, 2500)

    return () => {
      window.clearTimeout(timeoutId)
    }
  }, [toast])

  const displayedProducts = useMemo(() => {
    const normalizedQuery = deferredSearch.trim().toLowerCase()
    const filteredLocalProducts = normalizedQuery
      ? localProducts.filter((product) =>
          [product.title, product.brand, product.sku].some((value) =>
            value.toLowerCase().includes(normalizedQuery),
          ),
        )
      : localProducts

    return sortProducts([...filteredLocalProducts, ...products], sortConfig)
  }, [deferredSearch, localProducts, products, sortConfig])

  const loginHint = 'Тестовый логин DummyJSON: emilys / emilyspass'

  function updateLoginField<Key extends keyof LoginFormState>(key: Key, value: LoginFormState[Key]) {
    setLoginForm((current) => ({ ...current, [key]: value }))
    setLoginErrors((current) => ({ ...current, [key]: '' }))
    setAuthError('')
  }

  function updateProductField<Key extends keyof ProductFormState>(
    key: Key,
    value: ProductFormState[Key],
  ) {
    setProductForm((current) => ({ ...current, [key]: value }))
    setProductFormErrors((current) => ({ ...current, [key]: '' }))
  }

  function validateLoginForm() {
    const nextErrors: Partial<Record<keyof LoginFormState, string>> = {}

    if (!loginForm.username.trim()) {
      nextErrors.username = 'Введите логин.'
    }

    if (!loginForm.password.trim()) {
      nextErrors.password = 'Введите пароль.'
    }

    setLoginErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!validateLoginForm()) {
      return
    }

    setIsAuthenticating(true)
    setAuthError('')

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          username: loginForm.username.trim(),
          password: loginForm.password,
          expiresInMins: 60,
        }),
      })

      const payload = await response.json()

      if (!response.ok) {
        throw new Error(payload.message || 'Не удалось выполнить вход.')
      }

      const nextAuth = {
        token: payload.accessToken as string,
        username: payload.username as string,
      }

      const targetStorage = loginForm.remember ? window.localStorage : window.sessionStorage
      const alternateStorage = loginForm.remember ? window.sessionStorage : window.localStorage

      alternateStorage.removeItem(AUTH_STORAGE_KEY)
      targetStorage.setItem(AUTH_STORAGE_KEY, JSON.stringify(nextAuth))
      setAuth(nextAuth)
      setLoginForm(defaultLoginForm)
    } catch (error) {
      setAuthError(error instanceof Error ? error.message : 'Ошибка авторизации.')
    } finally {
      setIsAuthenticating(false)
    }
  }

  function handleLogout() {
    window.localStorage.removeItem(AUTH_STORAGE_KEY)
    window.sessionStorage.removeItem(AUTH_STORAGE_KEY)
    setAuth(null)
    setProducts([])
    setLocalProducts([])
    setSearchInput('')
    setProductsError('')
  }

  function toggleSort(key: keyof Product) {
    setSortConfig((current) => {
      if (current.key === key) {
        return {
          key,
          direction: current.direction === 'asc' ? 'desc' : 'asc',
        }
      }

      return {
        key,
        direction: key === 'price' || key === 'rating' || key === 'stock' ? 'desc' : 'asc',
      }
    })
  }

  function validateProductForm() {
    const nextErrors: Partial<Record<keyof ProductFormState, string>> = {}

    if (!productForm.title.trim()) {
      nextErrors.title = 'Укажите наименование.'
    }

    if (!productForm.price.trim()) {
      nextErrors.price = 'Укажите цену.'
    } else if (Number(productForm.price) <= 0 || Number.isNaN(Number(productForm.price))) {
      nextErrors.price = 'Цена должна быть больше нуля.'
    }

    if (!productForm.brand.trim()) {
      nextErrors.brand = 'Укажите вендора.'
    }

    if (!productForm.sku.trim()) {
      nextErrors.sku = 'Укажите артикул.'
    }

    setProductFormErrors(nextErrors)
    return Object.keys(nextErrors).length === 0
  }

  function handleProductSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()

    if (!validateProductForm()) {
      return
    }

    const nextProduct: Product = {
      id: Date.now(),
      title: productForm.title.trim(),
      price: Number(productForm.price),
      brand: productForm.brand.trim(),
      sku: productForm.sku.trim(),
      rating: 5,
      stock: 1,
    }

    setLocalProducts((current) => [nextProduct, ...current])
    setProductForm(defaultProductForm)
    setIsModalOpen(false)
    setToast({
      id: Date.now(),
      message: 'Товар добавлен.',
    })
  }

  if (!auth) {
    return (
      <main className="app-shell auth-layout">
        <section className="auth-panel auth-panel--intro">
          <span className="eyebrow">Aiti Guru</span>
          <h1>Панель управления товарами</h1>
          <p className="lead">
            Авторизация, поиск, сортировка и локальное добавление товаров в одном
            интерфейсе.
          </p>
          <div className="feature-grid">
            <article>
              <strong>Сессии</strong>
              <p>Чекбокс управляет хранением токена в `localStorage` или `sessionStorage`.</p>
            </article>
            <article>
              <strong>Товары</strong>
              <p>Список подгружается из API, поиск также выполняется через API.</p>
            </article>
            <article>
              <strong>UI-логика</strong>
              <p>Низкий рейтинг выделяется, сортировка сохраняется между перезагрузками.</p>
            </article>
          </div>
        </section>

        <section className="auth-panel auth-panel--form">
          <form className="auth-card" onSubmit={handleLoginSubmit}>
            <div className="auth-card__head">
              <h2>Вход</h2>
              <p>{loginHint}</p>
            </div>

            <label className="field">
              <span>Логин</span>
              <input
                type="text"
                value={loginForm.username}
                onChange={(event) => updateLoginField('username', event.target.value)}
                placeholder="Введите логин"
                autoComplete="username"
              />
              {loginErrors.username ? <small>{loginErrors.username}</small> : null}
            </label>

            <label className="field">
              <span>Пароль</span>
              <input
                type="password"
                value={loginForm.password}
                onChange={(event) => updateLoginField('password', event.target.value)}
                placeholder="Введите пароль"
                autoComplete="current-password"
              />
              {loginErrors.password ? <small>{loginErrors.password}</small> : null}
            </label>

            <label className="checkbox">
              <input
                type="checkbox"
                checked={loginForm.remember}
                onChange={(event) => updateLoginField('remember', event.target.checked)}
              />
              <span>Запомнить меня</span>
            </label>

            {authError ? <p className="form-error">{authError}</p> : null}

            <button className="primary-button" type="submit" disabled={isAuthenticating}>
              {isAuthenticating ? 'Входим...' : 'Войти'}
            </button>
          </form>
        </section>
      </main>
    )
  }

  return (
    <main className="app-shell dashboard-layout">
      <header className="topbar">
        <div>
          <span className="eyebrow">Каталог</span>
          <h1>Товары</h1>
        </div>

        <div className="topbar__actions">
          <div className="user-badge">
            <span className="user-badge__label">Пользователь</span>
            <strong>{auth.username}</strong>
          </div>
          <button className="secondary-button" type="button" onClick={handleLogout}>
            Выйти
          </button>
        </div>
      </header>

      <section className="toolbar">
        <label className="search-field">
          <span>Поиск по API</span>
          <input
            type="search"
            value={searchInput}
            onChange={(event) => setSearchInput(event.target.value)}
            placeholder="Название, вендор или артикул"
          />
        </label>

        <button className="primary-button" type="button" onClick={() => setIsModalOpen(true)}>
          Добавить
        </button>
      </section>

      <section className="table-card">
        {isLoadingProducts ? <div className="progress-bar" aria-hidden="true" /> : null}

        <div className="table-card__meta">
          <p>
            Найдено товаров: <strong>{displayedProducts.length}</strong>
          </p>
          <p>
            Сортировка: <strong>{tableColumns.find((column) => column.key === sortConfig.key)?.label}</strong>{' '}
            ({sortConfig.direction === 'asc' ? 'по возрастанию' : 'по убыванию'})
          </p>
        </div>

        {productsError ? <p className="banner-error">{productsError}</p> : null}

        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                {tableColumns.map((column) => (
                  <th key={column.key}>
                    {column.sortable ? (
                      <button
                        className="sort-button"
                        type="button"
                        onClick={() => toggleSort(column.key)}
                      >
                        {column.label}
                        <span aria-hidden="true">
                          {sortConfig.key === column.key
                            ? sortConfig.direction === 'asc'
                              ? '↑'
                              : '↓'
                            : '↕'}
                        </span>
                      </button>
                    ) : (
                      column.label
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {displayedProducts.map((product) => (
                <tr key={product.id}>
                  <td>{product.title}</td>
                  <td>${product.price.toFixed(2)}</td>
                  <td>{product.brand}</td>
                  <td>{product.sku}</td>
                  <td>
                    <span className={product.rating < 3 ? 'rating rating--low' : 'rating'}>
                      {product.rating.toFixed(1)}
                    </span>
                  </td>
                  <td>{product.stock}</td>
                </tr>
              ))}
              {!displayedProducts.length && !isLoadingProducts ? (
                <tr>
                  <td className="empty-state" colSpan={tableColumns.length}>
                    Ничего не найдено. Измените запрос или добавьте новый товар.
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>
      </section>

      {isModalOpen ? (
        <div className="modal-backdrop" role="presentation" onClick={() => setIsModalOpen(false)}>
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="add-product-title"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="modal-card__head">
              <div>
                <span className="eyebrow">Новый товар</span>
                <h2 id="add-product-title">Добавление товара</h2>
              </div>
              <button className="icon-button" type="button" onClick={() => setIsModalOpen(false)}>
                ×
              </button>
            </div>

            <form className="modal-form" onSubmit={handleProductSubmit}>
              <label className="field">
                <span>Наименование</span>
                <input
                  type="text"
                  value={productForm.title}
                  onChange={(event) => updateProductField('title', event.target.value)}
                  placeholder="Например, Wireless Mouse"
                />
                {productFormErrors.title ? <small>{productFormErrors.title}</small> : null}
              </label>

              <label className="field">
                <span>Цена</span>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={productForm.price}
                  onChange={(event) => updateProductField('price', event.target.value)}
                  placeholder="199.99"
                />
                {productFormErrors.price ? <small>{productFormErrors.price}</small> : null}
              </label>

              <label className="field">
                <span>Вендор</span>
                <input
                  type="text"
                  value={productForm.brand}
                  onChange={(event) => updateProductField('brand', event.target.value)}
                  placeholder="Logitech"
                />
                {productFormErrors.brand ? <small>{productFormErrors.brand}</small> : null}
              </label>

              <label className="field">
                <span>Артикул</span>
                <input
                  type="text"
                  value={productForm.sku}
                  onChange={(event) => updateProductField('sku', event.target.value)}
                  placeholder="MX-KEYS-01"
                />
                {productFormErrors.sku ? <small>{productFormErrors.sku}</small> : null}
              </label>

              <div className="modal-form__actions">
                <button className="secondary-button" type="button" onClick={() => setIsModalOpen(false)}>
                  Отмена
                </button>
                <button className="primary-button" type="submit">
                  Сохранить
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      {toast ? (
        <div className="toast" key={toast.id} role="status" aria-live="polite">
          {toast.message}
        </div>
      ) : null}
    </main>
  )
}

export default App
