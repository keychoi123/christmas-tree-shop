const API_URL = 'https://script.google.com/macros/s/AKfycbwJsYO8RXmqucLabjx6SMU-y1nn_9V-JzGO2ajfVYiAR86fPUwmGGxt0Ohv3x75lbAL/exec';
const PLACEHOLDER_IMG = 'https://' + 'placehold.co' + '/600x600/f4f1ea/2d5a27?text=Little+Pine';

async function postToApi(payload) {
  try {
    const res = await fetch(API_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(payload)
    });
    return await res.json();
  } catch (e) {
    await new Promise(r => setTimeout(r, 3500));
    return { ok: true, fallback: true };
  }
}


let appSettings = {};
let allProducts = [];
let cart = JSON.parse(localStorage.getItem('pine_cart') || '[]');
let selectedCategory = '全部';
let currentAngles = [];
let currentAngleIdx = 0;
let currentAdmin = JSON.parse(sessionStorage.getItem('pine_admin') || 'null');

document.addEventListener('DOMContentLoaded', () => {
  updateCartBadge();
  initSwipeAndZoom();
  fetchInitialData();

  // 支援從電郵按鈕直接跳轉至「查詢訂單」並自動填入訂單編號
  const params = new URLSearchParams(window.location.search);
  if (params.get('view') === 'track') {
    switchView('track');
    const oid = params.get('orderId');
    if (oid) document.getElementById('trackOrderId').value = oid;
  }
});


async function fetchInitialData() {
  try {
    const res = await fetch(`${API_URL}?action=all`);
    const data = await res.json();
    if (data.ok) {
      appSettings = data.settings || {};
      allProducts = data.products || [];
      applySettings();
      renderCategoryFilters();
      renderProducts();
    }
  } catch (err) {
    document.getElementById('productGrid').innerHTML = '<div class="loading-box">讀取森林資料失敗，請重新整理頁面。</div>';
  }
}

function applySettings() {
  const zh = appSettings.Store_Name_ZH || '聖誕樹之家';
  const en = appSettings.Store_Name_EN || 'Home of the Little Pines';
  document.title = `${zh} | ${en}`;
  document.getElementById('navStoreZh').textContent = zh;
  document.getElementById('navStoreEn').textContent = en;
  document.getElementById('footerStoreName').textContent = zh;

  if (appSettings.Show_Notice === '是' && appSettings.Notice_Text) {
    document.getElementById('noticeText').textContent = appSettings.Notice_Text;
    document.getElementById('noticeBar').classList.remove('hidden');
  } else {
    document.getElementById('noticeBar').classList.add('hidden');
  }

  if (appSettings.Hero_Title) document.getElementById('heroTitle').textContent = appSettings.Hero_Title;
  if (appSettings.Hero_Story) document.getElementById('heroStory').textContent = appSettings.Hero_Story;
  if (appSettings.IG_URL) document.getElementById('igLinkBtn').href = appSettings.IG_URL;

  if (appSettings.Show_Video === '是' && appSettings.Youtube_URL) {
    renderVideoGallery(appSettings.Youtube_URL);
  } else {
    document.getElementById('videoSection').classList.add('hidden');
  }
  renderPaymentInfo();
}

function renderVideoGallery(rawUrls) {
  const urls = String(rawUrls).split(',').map(s => s.trim()).filter(Boolean);
  const cardsHtml = urls.map(u => {
    // 1. 自動辨識 Instagram Reels 或貼文網址（加上完整直度播放器參數）
    const igMatch = u.match(/instagram\.com\/(reel|reels|p)\/([A-Za-z0-9_-]+)/);
    if (igMatch) {
      const postType = igMatch[1] === 'reels' ? 'reel' : igMatch[1];
      const embedSrc = 'https://www.' + 'instagram.com' + '/' + postType + '/' + igMatch[2] + '/embed/?cr=1&v=14&wp=540';
      return `<div class="ig-reel-card"><iframe src="${embedSrc}" frameborder="0" scrolling="no" allowtransparency="true" allowfullscreen="true"></iframe></div>`;
    }
    // 2. 自動辨識 YouTube 影片網址
    const ytMatch = u.match(/(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|embed\/|shorts\/))([^&?]+)/);
    if (ytMatch) {
      const embedSrc = 'https://www.' + 'youtube.com' + '/embed/' + ytMatch[1];
      return `<div class="yt-video-card"><div class="video-wrapper"><iframe src="${embedSrc}" frameborder="0" allowfullscreen></iframe></div></div>`;
    }
    return '';
  }).filter(Boolean).join('');

  if (cardsHtml) {
    document.getElementById('videoGallery').innerHTML = cardsHtml;
    document.getElementById('videoSection').classList.remove('hidden');
  } else {
    document.getElementById('videoSection').classList.add('hidden');
  }
}


function getCategoryList() {
  const raw = appSettings.Categories || '經典紅綠,雪白冬日,溫暖木系,夢幻粉彩';
  return raw.split(',').map(s => s.trim()).filter(Boolean);
}

function switchView(viewName) {
  ['Home', 'Shop', 'Track', 'Admin'].forEach(v => {
    document.getElementById(`view${v}`).classList.add('hidden');
    const btn = document.getElementById(`btnNav${v}`);
    if (btn) btn.classList.remove('active');
  });
  const cap = viewName.charAt(0).toUpperCase() + viewName.slice(1);
  document.getElementById(`view${cap}`).classList.remove('hidden');
  const activeBtn = document.getElementById(`btnNav${cap}`);
  if (activeBtn) activeBtn.classList.add('active');
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (viewName === 'admin' && currentAdmin) showAdminPanel();
}

function renderCategoryFilters() {
  const cats = ['全部', ...getCategoryList()];
  const box = document.getElementById('categoryFilters');
  box.innerHTML = cats.map(c =>
    `<button class="cat-pill ${c === selectedCategory ? 'active' : ''}" onclick="selectCategory('${c}')">${c}</button>`
  ).join('');
}

function selectCategory(cat) {
  selectedCategory = cat;
  renderCategoryFilters();
  renderProducts();
}

function renderProducts() {
  const grid = document.getElementById('productGrid');
  const hideSold = document.getElementById('hideSoldCheckbox').checked;
  const sort = document.getElementById('sortSelect').value;

  let list = allProducts.filter(p => p.Status !== '草稿(隱藏)');
  if (selectedCategory !== '全部') list = list.filter(p => p.Category === selectedCategory);
  if (hideSold) list = list.filter(p => p.Status === '上架中' && Number(p.Stock) > 0);

  if (sort === 'price_asc') list.sort((a, b) => Number(a.Price_HKD) - Number(b.Price_HKD));
  if (sort === 'price_desc') list.sort((a, b) => Number(b.Price_HKD) - Number(a.Price_HKD));

  if (list.length === 0) {
    grid.innerHTML = '<div class="loading-box">此分類暫時未有符合條件的聖誕樹 🎄</div>';
    return;
  }

  grid.innerHTML = list.map(p => {
    const isAvailable = p.Status === '上架中' && Number(p.Stock) > 0;
    const ribbon = !isAvailable
      ? `<span class="status-ribbon ${p.Status.includes('預留') ? 'status-reserved' : 'status-sold'}">${p.Status.includes('預留') ? '已預留' : '已找到新家 ❤️'}</span>`
      : '';
    return `
      <div class="product-card" onclick="openProductModal(${p._row})">
        <div class="card-img-wrap">
          <img src="${p.Main_Image || PLACEHOLDER_IMG}" alt="${p.English_Name}" loading="lazy">
          ${ribbon}
        </div>
        <div class="card-body">
          <div class="card-cat">${p.Category || '森林系列'}</div>
          <div class="card-title">${p.English_Name}</div>
          <p class="card-story-preview">${p.Story || ''}</p>
          <div class="card-footer">
            <span class="card-price">HK$ ${p.Price_HKD}</span>
            <span class="card-meta">${p.Height_CM || ''} • ${p.Crafting_Hours || ''}</span>
          </div>
        </div>
      </div>
    `;
  }).join('');
}

/* 半圓多角度滑動展示 */
function openProductModal(rowIdx) {
  const p = allProducts.find(item => item._row === rowIdx);
  if (!p) return;

  const rawAngles = [
    { label: '左30°', url: p.Left_30 },
    { label: '左15°', url: p.Left_15 },
    { label: '正面', url: p.Main_Image },
    { label: '右15°', url: p.Right_15 },
    { label: '右30°', url: p.Right_30 }
  ].filter(a => a.url);

  currentAngles = rawAngles.length ? rawAngles : [{ label: '正面', url: PLACEHOLDER_IMG }];
  const mainIdx = currentAngles.findIndex(a => a.label === '正面');
  currentAngleIdx = mainIdx >= 0 ? mainIdx : 0;

  // 產生帶有角度標籤（左30°、正面等）的縮圖列
  const details = String(p.Detail_Images || '').split(',').map(s => s.trim()).filter(Boolean);
  const allThumbItems = [
    ...currentAngles.map(a => ({ label: a.label, url: a.url })),
    ...details.map((url, i) => ({ label: `細節${i + 1}`, url }))
  ];
  document.getElementById('detailThumbs').innerHTML = allThumbItems.map((item, idx) => `
    <div style="text-align:center;">
      <img src="${item.url}" id="thumb_${idx}" onclick="setDirectImage('${item.url}', ${idx})" alt="${item.label}">
      <div style="font-size:0.68rem; color:#6e6a66; margin-top:2px;">${item.label}</div>
    </div>
  `).join('');

  // 更新大圖並同步亮起對應縮圖的綠色邊框
  updateAngleDisplay();

  document.getElementById('modalCategory').textContent = p.Category || '';
  document.getElementById('modalName').textContent = p.English_Name;
  document.getElementById('modalPrice').textContent = `HK$ ${p.Price_HKD}`;
  document.getElementById('modalHeight').textContent = p.Height_CM || '約 20cm';
  document.getElementById('modalHours').textContent = p.Crafting_Hours || '7+ 小時';
  document.getElementById('modalStory').textContent = p.Story || '';

  const btn = document.getElementById('modalAddCartBtn');
  const isAvailable = p.Status === '上架中' && Number(p.Stock) > 0;
  if (isAvailable) {
    btn.disabled = false;
    btn.textContent = '帶它回家（加入購物車）';
    btn.onclick = () => addToCart(p);
  } else {
    btn.disabled = true;
    btn.textContent = p.Status;
  }
  document.getElementById('productModal').classList.remove('hidden');
}

function updateAngleDisplay() {
  const item = currentAngles[currentAngleIdx];
  document.getElementById('angleImg').src = item.url;
  document.getElementById('angleDots').innerHTML = currentAngles.map((_, i) =>
    `<span class="angle-dot ${i === currentAngleIdx ? 'active' : ''}"></span>`
  ).join('');

  // 同步切換下方縮圖的綠色高亮邊框
  document.querySelectorAll('.detail-thumbs img').forEach((el, i) => {
    el.classList.toggle('active', i === currentAngleIdx);
  });
}


function setDirectImage(url, idx) {
  document.getElementById('angleImg').src = url;
  if (idx < currentAngles.length) {
    currentAngleIdx = idx;
    updateAngleDisplay();
  }
}

function closeProductModal() {
  document.getElementById('productModal').classList.add('hidden');
}

/* 左右滑動切換角度 + 全螢幕雙指縮放 */
/* 左右滑動切換角度（支援手機觸控 + 電腦滑鼠拖曳 + 左右箭頭按鈕）+ 全螢幕雙指縮放 */
function initSwipeAndZoom() {
  const viewer = document.getElementById('angleViewer');

  // 1. 手機觸控左右滑動
  let startX = 0;
  viewer.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
  viewer.addEventListener('touchend', e => {
    const diff = e.changedTouches[0].clientX - startX;
    if (Math.abs(diff) > 35 && currentAngles.length > 1) {
      if (diff < 0 && currentAngleIdx < currentAngles.length - 1) currentAngleIdx++;
      if (diff > 0 && currentAngleIdx > 0) currentAngleIdx--;
      updateAngleDisplay();
    }
  });

  // 2. 電腦滑鼠按住左右拖曳
  let mouseStartX = 0, isDragging = false;
  viewer.addEventListener('mousedown', e => {
    isDragging = true;
    mouseStartX = e.clientX;
  });
  window.addEventListener('mouseup', e => {
    if (!isDragging) return;
    isDragging = false;
    const diff = e.clientX - mouseStartX;
    if (Math.abs(diff) > 35 && currentAngles.length > 1) {
      if (diff < 0 && currentAngleIdx < currentAngles.length - 1) currentAngleIdx++;
      if (diff > 0 && currentAngleIdx > 0) currentAngleIdx--;
      updateAngleDisplay();
    }
  });

  // 3. 左右懸浮箭頭按鈕（‹ / ›）
  if (!document.getElementById('anglePrevBtn')) {
    const prevBtn = document.createElement('button');
    prevBtn.id = 'anglePrevBtn';
    prevBtn.className = 'angle-nav-btn angle-prev';
    prevBtn.innerHTML = '‹';
    prevBtn.onclick = e => {
      e.stopPropagation();
      if (currentAngleIdx > 0) { currentAngleIdx--; updateAngleDisplay(); }
    };

    const nextBtn = document.createElement('button');
    nextBtn.id = 'angleNextBtn';
    nextBtn.className = 'angle-nav-btn angle-next';
    nextBtn.innerHTML = '›';
    nextBtn.onclick = e => {
      e.stopPropagation();
      if (currentAngleIdx < currentAngles.length - 1) { currentAngleIdx++; updateAngleDisplay(); }
    };
    viewer.appendChild(prevBtn);
    viewer.appendChild(nextBtn);
  }

  // 4. 全螢幕雙指自由縮放
  const container = document.getElementById('zoomContainer');
  const img = document.getElementById('zoomImg');
  let scale = 1, initDist = 0, posX = 0, posY = 0, startPanX = 0, startPanY = 0;

  const applyTransform = () => {
    img.style.transform = `translate(${posX}px, ${posY}px) scale(${scale})`;
  };

  container.addEventListener('touchstart', e => {
    if (e.touches.length === 2) {
      initDist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
    } else if (e.touches.length === 1 && scale > 1) {
      startPanX = e.touches[0].clientX - posX;
      startPanY = e.touches[0].clientY - posY;
    }
  }, { passive: true });

  container.addEventListener('touchmove', e => {
    if (e.touches.length === 2 && initDist > 0) {
      const dist = Math.hypot(
        e.touches[0].clientX - e.touches[1].clientX,
        e.touches[0].clientY - e.touches[1].clientY
      );
      scale = Math.min(4, Math.max(1, scale * (dist / initDist)));
      initDist = dist;
      applyTransform();
    } else if (e.touches.length === 1 && scale > 1) {
      posX = e.touches[0].clientX - startPanX;
      posY = e.touches[0].clientY - startPanY;
      applyTransform();
    }
  }, { passive: true });

  img.addEventListener('dblclick', () => { scale = 1; posX = 0; posY = 0; applyTransform(); });
  window.resetZoomState = () => { scale = 1; posX = 0; posY = 0; applyTransform(); };
}

function openZoomLightbox(src) {
  document.getElementById('zoomImg').src = src;
  if (window.resetZoomState) window.resetZoomState();
  document.getElementById('zoomLightbox').classList.remove('hidden');
}

function closeZoomLightbox() {
  document.getElementById('zoomLightbox').classList.add('hidden');
}

/* 購物車與順豐下單 */
function addToCart(p) {
  if (cart.some(item => item.Tree_ID === p.Tree_ID)) {
    alert(`${p.English_Name} 已經在你的認領清單中了（每棵均為孤品）`);
    return;
  }
  cart.push({ Tree_ID: p.Tree_ID, English_Name: p.English_Name, Price_HKD: Number(p.Price_HKD) });
  localStorage.setItem('pine_cart', JSON.stringify(cart));
  updateCartBadge();
  closeProductModal();
  openCart();
}

function removeFromCart(idx) {
  cart.splice(idx, 1);
  localStorage.setItem('pine_cart', JSON.stringify(cart));
  updateCartBadge();
  renderCart();
}

function updateCartBadge() {
  document.getElementById('cartCount').textContent = cart.length;
}

let pendingOrderRow = 0;
let pendingOrderId = '';

function openCart() {
  document.getElementById('checkoutStep1').classList.remove('hidden');
  document.getElementById('checkoutStep2').classList.add('hidden');
  renderCart();
  renderGiftAndLightPreviews();
  document.getElementById('cartModal').classList.remove('hidden');
}

function renderGiftAndLightPreviews() {
  const boxWrap = document.getElementById('giftBoxPreviewBox');
  if (appSettings.GiftBox_Photo_URL) {
    document.getElementById('giftBoxPreviewImg').src = appSettings.GiftBox_Photo_URL;
    boxWrap.classList.remove('hidden');
  } else {
    boxWrap.classList.add('hidden');
  }
  updateLightPreview();
}

function updateLightPreview() {
  const val = document.getElementById('custNote').value;
  const wrap = document.getElementById('lightPreviewBox');
  const img = document.getElementById('lightPreviewImg');
  const title = document.getElementById('lightPreviewTitle');

  if (val.includes('暖黃光') && appSettings.Light_Warm_URL) {
    title.textContent = '✨ 暖黃光亮燈效果參考';
    img.src = appSettings.Light_Warm_URL;
    wrap.classList.remove('hidden');
  } else if (val.includes('夢幻幻彩') && appSettings.Light_Rainbow_URL) {
    title.textContent = '🌈 夢幻幻彩亮燈效果參考';
    img.src = appSettings.Light_Rainbow_URL;
    wrap.classList.remove('hidden');
  } else {
    wrap.classList.add('hidden');
  }
}


function closeCart() {
  document.getElementById('cartModal').classList.add('hidden');
}

function renderCart() {
  const list = document.getElementById('cartItemsList');
  if (!cart.length) {
    list.innerHTML = '<p class="sub-text">購物車暫時空空的，快去森林挑選一棵吧 🎄</p>';
    document.getElementById('cartTotal').textContent = '0';
    return;
  }
  let total = 0;
  list.innerHTML = cart.map((item, i) => {
    total += item.Price_HKD;
    return `
      <div class="cart-item">
        <span>🎄 <strong>${item.English_Name}</strong></span>
        <div>
          <span>HK$ ${item.Price_HKD}</span>
          <button type="button" class="btn-outline btn-sm" onclick="removeFromCart(${i})" style="margin-left:8px;">移除</button>
        </div>
      </div>
    `;
  }).join('');
  document.getElementById('cartTotal').textContent = total;
}

const SF_URLS = {
  '順豐智能櫃': 'https://hk.sf-express.com/hk/tc/more/sf-locker',
  '順豐站': 'https://hk.sf-express.com/hk/tc/more/sf-store-address',
  '順豐營業點': 'https://hk.sf-express.com/hk/tc/more/sf-service-partner-address',
  '工商或住宅地址': 'https://hk.sf-express.com/hk/tc/more/sf-locker'
};

function updateSfPlaceholder() {
  const m = document.getElementById('sfMethod').value;
  const input = document.getElementById('sfAddress');
  const link = document.getElementById('sfExternalLink');
  const targetUrl = SF_URLS[m] || SF_URLS['順豐智能櫃'];
  if (link) link.href = targetUrl;

  if (m === '順豐智能櫃') input.placeholder = '例如：H852FE01P 或 太古城中心順豐智能櫃';
  else if (m === '順豐站') input.placeholder = '例如：852BAL 或 旺角順豐站地址';
  else if (m === '順豐營業點') input.placeholder = '例如：852A 或 順豐營業點地址';
  else input.placeholder = '請輸入完整工商或住宅收件地址';
}

function openSfModal() {
  const m = document.getElementById('sfMethod').value;
  const targetUrl = SF_URLS[m] || SF_URLS['順豐智能櫃'];
  document.getElementById('sfLookupFrame').src = targetUrl;
  document.getElementById('sfModalFallbackLink').href = targetUrl;
  document.getElementById('sfLookupModal').classList.remove('hidden');
}

function closeSfModal() {
  document.getElementById('sfLookupModal').classList.add('hidden');
}

function renderPaymentInfo(methodOverride) {
  const method = methodOverride || document.getElementById('paymentMethod').value;
  const box = document.getElementById('paymentInfoBox');
  let info = '', qr = '';
  if (method === 'PayMe') { info = appSettings.PayMe_Info; qr = appSettings.PayMe_QR_URL; }
  else if (method === '轉數快 FPS') { info = appSettings.FPS_Info; qr = appSettings.FPS_QR_URL; }
  else { info = appSettings.AlipayHK_Info; qr = appSettings.AlipayHK_QR_URL; }

  box.innerHTML = `
    <strong>${method} 收款資料：</strong>
    <p style="margin-top:4px; white-space:pre-line;">${info || '請按指示轉帳'}</p>
    ${qr ? `<img src="${qr}" alt="${method} QR Code">` : ''}
  `;
}

function compressImageFile(file, maxWidth = 1000, addWatermark = true) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = e => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        let w = img.width, h = img.height;
        if (w > maxWidth) { h = Math.round(h * (maxWidth / w)); w = maxWidth; }
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, w, h);

        // 自動加上 @everymore_group 品牌浮水印
        if (addWatermark) {
          const fontSize = Math.max(16, Math.round(w * 0.026));
          ctx.font = `600 ${fontSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif`;
          ctx.textAlign = 'right';
          ctx.textBaseline = 'bottom';
          const padX = Math.round(w * 0.03);
          const padY = Math.round(h * 0.025);

          // 柔和深色陰影（確保在淺色或雪白毛冷背景上依然清晰可見）
          ctx.shadowColor = 'rgba(0, 0, 0, 0.55)';
          ctx.shadowBlur = 6;
          ctx.shadowOffsetX = 1;
          ctx.shadowOffsetY = 1;

          ctx.fillStyle = 'rgba(255, 255, 255, 0.85)';
          ctx.fillText('@everymore_group', w - padX, h - padY);
        }

        const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
        resolve(dataUrl.split(',')[1]);
      };
      img.onerror = reject;
      img.src = e.target.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

async function submitOrderStep1(e) {
  e.preventDefault();
  if (!cart.length) { alert('請先選擇至少一棵聖誕樹！'); return; }
  const btn = document.getElementById('submitOrderBtn');
  btn.disabled = true;
  btn.textContent = '正在為你鎖定聖誕樹，請稍候...';

  try {
    const totalAmount = cart.reduce((sum, i) => sum + i.Price_HKD, 0);
    const itemsSummary = cart.map(i => `${i.English_Name} (${i.Tree_ID}) - HK$${i.Price_HKD}`).join('\n');
    const treeIds = cart.map(i => i.Tree_ID);
    const chosenPay = document.getElementById('paymentMethod').value;
    const custPhone = document.getElementById('custPhone').value.trim();

    const result = await postToApi({
      type: 'create_order',
      treeIds,
      itemsSummary,
      totalAmount,
      customerName: document.getElementById('custName').value.trim(),
      phone: custPhone,
      email: document.getElementById('custEmail').value.trim(),
      sfMethod: document.getElementById('sfMethod').value,
      sfAddress: document.getElementById('sfAddress').value.trim(),
      paymentMethod: chosenPay,
      note: document.getElementById('custNote').value.trim()
    });

    if (result.ok) {
      pendingOrderId = result.orderId || '';
      pendingOrderRow = result.orderRow || 0;

      // 如走進 no-cors 備援通道，自動向後端查詢剛剛建立的最新訂單編號
      if (!pendingOrderId) {
        const listRes = await fetch(`${API_URL}?action=admin_orders`);
        const listData = await listRes.json();
        const latest = (listData.orders || []).find(o => String(o.phone).trim() === custPhone);
        if (latest) {
          pendingOrderId = latest.orderId;
          pendingOrderRow = latest._row;
        }
      }

      cart = [];
      localStorage.removeItem('pine_cart');
      updateCartBadge();
      await fetchInitialData();

      document.getElementById('createdOrderId').textContent = pendingOrderId || '已建立（請查收確認電郵）';
      renderPaymentInfo(chosenPay);
      document.getElementById('checkoutStep1').classList.add('hidden');
      document.getElementById('checkoutStep2').classList.remove('hidden');
    }
  } catch (err) {
    alert('提交失敗，請檢查網絡後重試。');
  } finally {
    btn.disabled = false;
    btn.textContent = '確認認領並前往付款 →';
  }
}

async function uploadStep2Proof() {
  const file = document.getElementById('paymentProofFile').files[0];
  if (!file) { alert('請先選擇你的付款截圖相片！'); return; }
  const btn = document.getElementById('uploadProofBtn');
  btn.disabled = true;
  btn.textContent = '正在上傳截圖...';
  try {
    // 客人付款截圖不加品牌浮水印（第三個參數設為 false）
    const b64 = await compressImageFile(file, 1000, false);
    const data = await postToApi({
      type: 'upload_tree_photo',
      sheetName: 'Orders',
      rowIndex: pendingOrderRow,
      colIndex: 12,
      treeId: pendingOrderId,
      slotKey: 'PaymentProof',
      mimeType: 'image/jpeg',
      base64Data: b64
    });
    if (data.ok) {
      alert('✅ 付款截圖已成功上傳！我們核對後會盡快為你包裝並上傳包網實拍相。');
      finishCheckoutAndTrack();
    }
  } finally {
    btn.disabled = false;
    btn.textContent = '上傳付款截圖';
  }
}

function finishCheckoutAndTrack() {
  document.getElementById('checkoutForm').reset();
  closeCart();
  switchView('track');
  if (pendingOrderId) document.getElementById('trackOrderId').value = pendingOrderId;
}

/* 客人查詢訂單、補傳付款截圖與查看包網實拍 */
async function searchOrder() {
  const orderId = document.getElementById('trackOrderId').value.trim();
  const phone4 = document.getElementById('trackPhone4').value.trim();
  const box = document.getElementById('trackResult');
  if (!orderId || phone4.length !== 4) { alert('請輸入完整訂單編號及電話最後 4 位數字'); return; }

  box.classList.remove('hidden');
  box.innerHTML = '正在查詢訂單資料...';
  const res = await fetch(`${API_URL}?action=order&orderId=${encodeURIComponent(orderId)}`);
  const data = await res.json();

  if (!data.order || data.order.phoneLast4 !== phone4) {
    box.innerHTML = '<p style="color:#c0392b;">找不到相符的訂單，請核對訂單編號及電話後 4 位。</p>';
    return;
  }
  const o = data.order;
  box.innerHTML = `
    <h3>訂單編號：${o.orderId}</h3>
    <p><strong>目前進度：</strong><span class="badge">${o.orderStatus}</span></p>
    <p style="margin-top:8px;"><strong>認領項目：</strong><br>${String(o.items).replace(/\s*\(TREE-\d+\)/g, '').replace(/\n/g, '<br>')}</p>
    <p style="margin-top:8px;"><strong>付款方式：</strong>${o.paymentMethod} ${o.paymentProofUrl ? '（✅ 已上傳付款截圖）' : '（⚠️ 尚未上傳付款截圖）'}</p>
    ${o.paymentProofUrl ? `
      <div style="margin-top:8px;">
        <button type="button" class="btn-outline btn-sm" onclick="document.getElementById('trackProofBox').classList.toggle('hidden')">🖼️ 點擊查看 / 隱藏已上傳付款截圖</button>
        <div id="trackProofBox" class="hidden" style="margin-top:8px;">
          <img src="${o.paymentProofUrl}" class="packed-photo-preview" style="max-height:220px; cursor:zoom-in;" onclick="openZoomLightbox(this.src)">
        </div>
      </div>
    ` : ''}
    <div style="margin-top:8px;">
      <label class="btn-outline btn-sm" style="cursor:pointer;">
        📸 ${o.paymentProofUrl ? '重新上傳付款截圖' : '補傳付款截圖'}
        <input type="file" accept="image/*" class="hidden" onchange="reuploadOrderProof(this, ${o._row}, '${o.orderId}')">
      </label>
    </div>
    <p style="margin-top:10px;"><strong>順豐收件：</strong>${o.sfMethod} - ${o.sfAddress}</p>
    ${o.sfTrackingNo ? `<p style="margin-top:8px;"><strong>順豐運單號：</strong><code>${o.sfTrackingNo}</code></p>` : ''}
${(() => {
  const parts = String(o.packedPhotoUrl || '').split('|');
  const boxUrl = parts[0] || '';
  const bubbleUrl = parts[1] || '';
  if (!boxUrl && !bubbleUrl) {
    return '<p class="sub-text" style="margin-top:10px;">包裝完成後，入盒及泡泡紙保護實拍相片將會顯示於此處。</p>';
  }
  return `
    <div style="margin-top:12px;">
      <strong>📦 發貨前雙重保護實拍（點擊可放大）：</strong>
      <div style="display:grid; grid-template-columns:1fr 1fr; gap:10px; margin-top:8px;">
        ${boxUrl ? `<div><img src="${boxUrl}" class="packed-photo-preview" style="margin-top:0; cursor:zoom-in;" onclick="openZoomLightbox(this.src)"><div style="font-size:0.78rem; text-align:center; color:#6e6a66;">1. 禮盒入盒實拍</div></div>` : ''}
        ${bubbleUrl ? `<div><img src="${bubbleUrl}" class="packed-photo-preview" style="margin-top:0; cursor:zoom-in;" onclick="openZoomLightbox(this.src)"><div style="font-size:0.78rem; text-align:center; color:#6e6a66;">2. 泡泡紙防撞保護</div></div>` : ''}
      </div>
    </div>
  `;
})()}
  `;
}


async function reuploadOrderProof(input, rowIdx, orderId) {
  const file = input.files[0];
  if (!file) return;
  const b64 = await compressImageFile(file, 1000, false);
  const data = await postToApi({
    type: 'upload_tree_photo',
    sheetName: 'Orders',
    rowIndex: rowIdx,
    colIndex: 12,
    treeId: orderId,
    slotKey: 'PaymentProof',
    mimeType: 'image/jpeg',
    base64Data: b64
  });
  if (data.ok) { alert('✅ 付款截圖已成功上傳！'); searchOrder(); }
}


/* 4 位 Admin 後台登入與商品管理 */
async function adminLogin() {
  const pinInput = document.getElementById('adminPinInput');
  const pin = pinInput.value.trim();
  if (!pin) { alert('請輸入 PIN 碼'); return; }

  const btn = document.querySelector('#adminLoginBox button');
  btn.disabled = true;
  btn.textContent = '驗證 PIN 碼中...';

  try {
    const data = await postToApi({ type: 'admin_login', pin });
    if (data.ok && data.admin) {
      currentAdmin = data.admin;
      sessionStorage.setItem('pine_admin', JSON.stringify(currentAdmin));
      pinInput.value = '';
      showAdminPanel();
    } else {
      alert(data.error || 'PIN 碼不正確，請重試');
    }
  } catch (err) {
    alert('連線失敗，請稍後再試');
  } finally {
    btn.disabled = false;
    btn.textContent = '登入後台';
  }
}


function adminLogout() {
  currentAdmin = null;
  sessionStorage.removeItem('pine_admin');
  document.getElementById('adminLoginBox').classList.remove('hidden');
  document.getElementById('adminPanel').classList.add('hidden');
}

function showAdminPanel() {
  document.getElementById('adminLoginBox').classList.add('hidden');
  document.getElementById('adminPanel').classList.remove('hidden');
  document.getElementById('adminWelcome').textContent = `你好，${currentAdmin.name}`;
  document.getElementById('adminRoleBadge').textContent = currentAdmin.role;
  renderAdminProducts();
  renderAdminSettingsForm();
}

function switchAdminTab(tab) {
  ['Products', 'Orders', 'Settings'].forEach(t => document.getElementById(`adminTab${t}`).classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  event.target.classList.add('active');
  document.getElementById(`adminTab${tab.charAt(0).toUpperCase() + tab.slice(1)}`).classList.remove('hidden');
  if (tab === 'orders') loadAdminOrders();
}

function renderAdminProducts() {
  const box = document.getElementById('adminProductList');
  box.innerHTML = allProducts.map(p => `
    <div class="admin-item-card">
      <div style="display:flex; align-items:center; gap:12px;">
        <img src="${p.Main_Image || PLACEHOLDER_IMG}" style="width:56px; height:56px; object-fit:cover; border-radius:8px;">
        <div>
          <strong>${p.Tree_ID} • ${p.English_Name}</strong> <span class="badge">${p.Status}</span>
          <div class="sub-text" style="margin:0;">${p.Category} | HK$${p.Price_HKD} | 庫存: ${p.Stock}</div>
        </div>
      </div>
      <div style="display:flex; gap:8px;">
        <button class="btn-outline btn-sm" onclick="openProductEditor(${p._row})">編輯 / 上傳相片</button>
        <button class="btn-outline btn-sm" style="color:#b8332a; border-color:#b8332a;" onclick="deleteProduct(${p._row}, '${p.Tree_ID}', '${p.English_Name}')">🗑️ 刪除</button>
      </div>
    </div>
  `).join('');
}

async function deleteProduct(rowIdx, treeId, name) {
  if (!confirm(`⚠️ 確定要刪除「${treeId} (${name})」嗎？\n\n此動作會同時刪除 Google Sheets 資料及 Google Drive 內的相片資料夾！`)) {
    return;
  }
  await postToApi({
    type: 'delete_product',
    rowIndex: rowIdx,
    treeId: treeId
  });
  await fetchInitialData();
  renderAdminProducts();
  alert(`✅ 已成功刪除 ${treeId} (${name}) 及相關相片！`);
}

function openProductEditor(rowIdx = 0) {
  const catSel = document.getElementById('editCategory');
  catSel.innerHTML = getCategoryList().map(c => `<option value="${c}">${c}</option>`).join('');

  if (!rowIdx) {
    document.getElementById('editorTitle').textContent = '新增一棵聖誕樹';
    document.getElementById('productEditorForm').reset();
    document.getElementById('editRowIndex').value = '';
    document.getElementById('editTreeId').value = '';
    document.getElementById('photoUploadZone').classList.add('hidden');
  } else {
    const p = allProducts.find(item => item._row === rowIdx);
    document.getElementById('editorTitle').textContent = `編輯 ${p.Tree_ID} (${p.English_Name})`;
    document.getElementById('editRowIndex').value = p._row;
    document.getElementById('editTreeId').value = p.Tree_ID;
    document.getElementById('editName').value = p.English_Name;
    document.getElementById('editCategory').value = p.Category;
    document.getElementById('editHeight').value = String(p.Height_CM || '').replace(/[^0-9.]/g, '');
    document.getElementById('editHours').value = String(p.Crafting_Hours || '').replace(/[^0-9.]/g, '');
    document.getElementById('editPrice').value = p.Price_HKD;
    document.getElementById('editStock').value = p.Stock;
    document.getElementById('editStatus').value = p.Status;
    document.getElementById('editStory').value = p.Story;
    renderPhotoSlots(p);
  }
  document.getElementById('editorModal').classList.remove('hidden');
}

function closeProductEditor() {
  document.getElementById('editorModal').classList.add('hidden');
}

function renderPhotoSlots(p) {
  const zone = document.getElementById('photoUploadZone');
  zone.classList.remove('hidden');
  document.getElementById('saveProductBtn').textContent = '✅ 完成並關閉視窗';

  const slots = [
    { key: 'Main_Image', label: '正面主圖', col: 10, url: p.Main_Image },
    { key: 'Left_30', label: '左 30 度', col: 11, url: p.Left_30 },
    { key: 'Left_15', label: '左 15 度', col: 12, url: p.Left_15 },
    { key: 'Right_15', label: '右 15 度', col: 13, url: p.Right_15 },
    { key: 'Right_30', label: '右 30 度', col: 14, url: p.Right_30 }
  ];

  document.getElementById('photoSlotsGrid').innerHTML = slots.map(s => `
    <div class="photo-slot">
      ${s.url ? `<img src="${s.url}">` : '<div style="height:90px;line-height:90px;color:#aaa;">未上載</div>'}
      <div style="margin-bottom:6px;"><strong>${s.label}</strong></div>
      <div style="display:flex; flex-direction:column; gap:5px;">
        <label class="btn-primary btn-sm" style="cursor:pointer; text-align:center; padding:5px 8px; font-size:0.78rem;">
          📷 直接拍照
          <input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadSlotPhoto(this, ${p._row}, '${p.Tree_ID}', '${s.key}', ${s.col})">
        </label>
        <label class="btn-outline btn-sm" style="cursor:pointer; text-align:center; padding:4px 8px; font-size:0.78rem;">
          🖼️ 相簿選圖
          <input type="file" accept="image/*" class="hidden" onchange="uploadSlotPhoto(this, ${p._row}, '${p.Tree_ID}', '${s.key}', ${s.col})">
        </label>
      </div>
    </div>
  `).join('');
}

async function uploadSlotPhoto(input, rowIdx, treeId, slotKey, colIdx) {
  const file = input.files[0];
  if (!file) return;
  const slotBox = input.parentElement;
  const origHtml = slotBox.innerHTML;
  slotBox.innerHTML = '<div style="padding:30px 0;color:#2d5a27;font-weight:bold;">⏳ 壓縮並上載中...</div>';

  try {
    const b64 = await compressImageFile(file, 800);
    const data = await postToApi({
      type: 'upload_tree_photo',
      rowIndex: rowIdx,
      colIndex: colIdx,
      treeId,
      slotKey,
      mimeType: 'image/jpeg',
      base64Data: b64,
      adminName: currentAdmin ? currentAdmin.name : 'Admin'
    });
    if (data.ok) {
      await fetchInitialData();
      renderAdminProducts();
      openProductEditor(rowIdx);
      alert('✅ 相片已成功拍照上載！');
    } else {
      throw new Error(data.error || '上載失敗');
    }
  } catch (err) {
    alert('❌ 上載失敗：' + err.message);
    slotBox.innerHTML = origHtml;
  }
}

async function saveProductForm(e) {
  e.preventDefault();
  const btn = document.getElementById('saveProductBtn');
  const isNewCreation = !document.getElementById('editRowIndex').value;
  btn.disabled = true;
  btn.textContent = '儲存中...';

  try {
    const savedName = document.getElementById('editName').value.trim();
    const rawHeight = document.getElementById('editHeight').value.trim();
    const rawHours = document.getElementById('editHours').value.trim();

    const data = await postToApi({
      type: 'save_product',
      rowIndex: document.getElementById('editRowIndex').value,
      treeId: document.getElementById('editTreeId').value,
      englishName: savedName,
      category: document.getElementById('editCategory').value,
      heightCm: rawHeight ? `${rawHeight}cm` : '',
      craftingHours: rawHours ? `${rawHours} 小時` : '',
      priceHkd: document.getElementById('editPrice').value,
      stock: document.getElementById('editStock').value,
      status: document.getElementById('editStatus').value,
      story: document.getElementById('editStory').value.trim(),
      adminName: currentAdmin ? currentAdmin.name : 'Admin'
    });

    if (data.ok) {
      await fetchInitialData();
      renderAdminProducts();

      if (isNewCreation) {
        const targetProd = data.rowIndex
          ? allProducts.find(p => p._row == data.rowIndex)
          : allProducts.slice().reverse().find(p => p.English_Name === savedName);

        if (targetProd) {
          alert(`已建立 ${targetProd.Tree_ID}！現在可以直接點擊下方「📷 直接拍照」上傳相片。`);
          openProductEditor(targetProd._row);
          return;
        }
      }

      alert('✅ 聖誕樹資料已儲存！');
      closeProductEditor();
    }
  } finally {
    btn.disabled = false;
    if (!document.getElementById('editorModal').classList.contains('hidden')) {
      btn.textContent = '✅ 完成並關閉視窗';
    }
  }
}

/* 後台訂單與包網實拍管理 */
let adminOrdersCache = [];
let adminOrderFilter = 'active'; // 預設隱藏「已取消」訂單

async function loadAdminOrders() {
  const box = document.getElementById('adminOrderList');
  box.innerHTML = '載入訂單中...';
  const res = await fetch(`${API_URL}?action=admin_orders`);
  const data = await res.json();
  adminOrdersCache = data.orders || [];
  renderAdminOrdersList();
}

function setAdminOrderFilter(filterVal) {
  adminOrderFilter = filterVal;
  renderAdminOrdersList();
}

function renderAdminOrdersList() {
  const box = document.getElementById('adminOrderList');
  const filterBarHtml = `
    <div style="display:flex; gap:8px; flex-wrap:wrap; margin-bottom:12px; align-items:center;">
      <span style="font-size:0.88rem; font-weight:600;">篩選進度：</span>
      <select onchange="setAdminOrderFilter(this.value)" style="padding:6px 10px; border-radius:8px; border:1px solid #d5cfc7;">
        <option value="active" ${adminOrderFilter === 'active' ? 'selected' : ''}>進行中訂單（隱藏已取消）</option>
        <option value="all" ${adminOrderFilter === 'all' ? 'selected' : ''}>全部訂單（含已取消）</option>
        <option value="待核對付款" ${adminOrderFilter === '待核對付款' ? 'selected' : ''}>待核對付款</option>
        <option value="已確認付款(準備包裝)" ${adminOrderFilter === '已確認付款(準備包裝)' ? 'selected' : ''}>已確認付款(準備包裝)</option>
        <option value="已包網待寄出" ${adminOrderFilter === '已包網待寄出' ? 'selected' : ''}>已包網待寄出</option>
        <option value="已寄出" ${adminOrderFilter === '已寄出' ? 'selected' : ''}>已寄出</option>
        <option value="已取消" ${adminOrderFilter === '已取消' ? 'selected' : ''}>已取消</option>
      </select>
    </div>
  `;

  let list = adminOrdersCache;
  if (adminOrderFilter === 'active') {
    list = list.filter(o => o.orderStatus !== '已取消');
  } else if (adminOrderFilter !== 'all') {
    list = list.filter(o => o.orderStatus === adminOrderFilter);
  }

  const cardsHtml = list.map(o => {
    const pParts = String(o.packedPhotoUrl || '').split('|');
    const boxPhoto = pParts[0] || '';
    const bubblePhoto = pParts[1] || '';
    return `
    <div class="admin-item-card" style="flex-direction:column; align-items:stretch;">
      <div style="display:flex; justify-content:space-between; flex-wrap:wrap; gap:8px;">
        <strong>${o.orderId} • ${o.customerName} (${o.phone})</strong>
        <span class="badge">${o.orderStatus}</span>
      </div>
      <div class="sub-text" style="margin:6px 0;">
        項目：${o.items} | 總額：HK$${o.totalAmount} (${o.paymentMethod})<br>
        順豐：${o.sfMethod} - ${o.sfAddress} ${o.note ? `| ${o.note}` : ''}
      </div>

      ${(o.paymentProofUrl || boxPhoto || bubblePhoto) ? `
        <div style="display:flex; gap:12px; flex-wrap:wrap; margin:6px 0 10px; background:#faf8f5; padding:8px 12px; border-radius:8px; border:1px solid #e6e0d8;">
          ${o.paymentProofUrl ? `
            <div style="text-align:center;">
              <img src="${o.paymentProofUrl}" style="width:68px; height:68px; object-fit:cover; border-radius:6px; border:1px solid #ccc; cursor:zoom-in;" onclick="openZoomLightbox(this.src)">
              <div style="font-size:0.72rem; color:#6e6a66;">入數紙</div>
            </div>
          ` : ''}
          ${boxPhoto ? `
            <div style="text-align:center;">
              <img src="${boxPhoto}" style="width:68px; height:68px; object-fit:cover; border-radius:6px; border:1px solid #2d5a27; cursor:zoom-in;" onclick="openZoomLightbox(this.src)">
              <div style="font-size:0.72rem; color:#2d5a27; font-weight:600;">1. 入盒相</div>
            </div>
          ` : ''}
          ${bubblePhoto ? `
            <div style="text-align:center;">
              <img src="${bubblePhoto}" style="width:68px; height:68px; object-fit:cover; border-radius:6px; border:1px solid #2d5a27; cursor:zoom-in;" onclick="openZoomLightbox(this.src)">
              <div style="font-size:0.72rem; color:#2d5a27; font-weight:600;">2. 泡泡紙相</div>
            </div>
          ` : ''}
        </div>
      ` : ''}

      <div style="display:flex; gap:8px; flex-wrap:wrap; align-items:center;">
        <select id="st_${o._row}" style="padding:6px; border-radius:6px;">
          ${['待核對付款', '已確認付款(準備包裝)', '已包網待寄出', '已寄出', '已取消'].map(s => `<option value="${s}" ${o.orderStatus === s ? 'selected' : ''}>${s}</option>`).join('')}
        </select>
        <input type="text" id="sf_${o._row}" value="${o.sfTrackingNo || ''}" placeholder="輸入順豐運單號" style="padding:6px; border-radius:6px; border:1px solid #ccc;">
        <label class="btn-primary btn-sm" style="cursor:pointer;">
          📷 1.入盒相
          <input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadPackedPhoto(this, ${o._row}, '${o.orderId}', 'Packed_Box')">
        </label>
        <label class="btn-primary btn-sm" style="cursor:pointer;">
          🫧 2.泡泡紙相
          <input type="file" accept="image/*" capture="environment" class="hidden" onchange="uploadPackedPhoto(this, ${o._row}, '${o.orderId}', 'Packed_Bubble')">
        </label>
        <button class="btn-primary btn-sm" onclick="saveOrderRow(${o._row})">更新訂單</button>
        <button class="btn-outline btn-sm" style="color:#b8332a; border-color:#b8332a;" onclick="deleteOrder(${o._row}, '${o.orderId}')">🗑️ 刪除</button>
      </div>
    </div>
  `;
  }).join('') || '<p class="sub-text">此篩選條件下暫無訂單</p>';
  box.innerHTML = filterBarHtml + cardsHtml;
}


async function uploadPackedPhoto(input, rowIdx, orderId, slotKey = 'Packed_Box') {
  const file = input.files[0];
  if (!file) return;
  const labelBox = input.parentElement;
  const origText = labelBox.childNodes[0].textContent;
  labelBox.childNodes[0].textContent = '⏳ 上載中... ';

  try {
    const b64 = await compressImageFile(file, 1000, true);
    const data = await postToApi({
      type: 'upload_tree_photo',
      sheetName: 'Orders',
      rowIndex: rowIdx,
      colIndex: 14,
      treeId: orderId,
      slotKey: slotKey,
      mimeType: 'image/jpeg',
      base64Data: b64,
      adminName: currentAdmin ? currentAdmin.name : 'Admin'
    });
    if (data.ok) {
      const labelName = slotKey === 'Packed_Bubble' ? '2. 泡泡紙保護相' : '1. 禮盒入盒相';
      alert(`✅「${labelName}」已成功上傳！客人現在可以在查詢訂單看到。`);
      loadAdminOrders();
    }
  } finally {
    labelBox.childNodes[0].textContent = origText;
  }
}

async function deleteOrder(rowIdx, orderId) {
  if (!confirm(`⚠️ 確定要刪除訂單「${orderId}」嗎？\n\n此動作會刪除訂單紀錄及相關相片，並自動將該訂單的聖誕樹恢復為「上架中」！`)) {
    return;
  }
  const data = await postToApi({
    type: 'delete_order',
    rowIndex: rowIdx,
    orderId: orderId
  });
  if (data.ok) {
    await fetchInitialData();
    renderAdminProducts();
    alert(`✅ 已成功刪除訂單 ${orderId}，相關聖誕樹已自動恢復上架！`);
    await loadAdminOrders();
  } else {
    alert('❌ 刪除失敗：' + (data.error || '請確認 Apps Script 已發布最新版本'));
  }
}


async function saveOrderRow(rowIdx) {
  const newStatus = document.getElementById(`st_${rowIdx}`).value;
  await postToApi({
    type: 'update_order',
    rowIndex: rowIdx,
    orderStatus: newStatus,
    sfTrackingNo: document.getElementById(`sf_${rowIdx}`).value.trim(),
    adminName: currentAdmin ? currentAdmin.name : 'Admin'
  });
  // 若取消訂單，同步重新載入商品資料，讓樹立刻恢復上架
  if (newStatus === '已取消') {
    await fetchInitialData();
    renderAdminProducts();
    alert('✅ 訂單已取消，該棵聖誕樹已自動恢復為「上架中」狀態！');
  } else {
    alert('✅ 訂單進度與順豐單號已更新！');
  }
  loadAdminOrders();
}




/* 後台動態修改網站名稱、分類與公告 */
/* 後台動態修改網站名稱、分類、收款說明與 QR Code 上傳 */
/* 後台動態修改網站名稱、分類、IG/YouTube 3 影片與公告 */
function renderAdminSettingsForm() {
  const existingUrls = String(appSettings.Youtube_URL || '').split(',').map(s => s.trim());

  const fields = [
    ['Store_Name_ZH', '網站中文名稱'],
    ['Store_Name_EN', '網站英文名稱'],
    ['Categories', '風格分類（用英文逗號分隔）'],
    ['Show_Notice', '顯示頂部公告（填 是 或 否）'],
    ['Notice_Text', '公告內容'],
    ['Hero_Title', '首頁主標題'],
    ['Hero_Story', '首頁故事介紹'],
    ['Show_Video', '是否顯示 IG / YouTube 精選影片（填 是 或 否）']
  ];

  const tailFields = [
    ['IG_URL', 'Instagram 專頁連結'],
    ['PayMe_Info', 'PayMe 收款說明（電話/連結）'],
    ['FPS_Info', '轉數快 FPS 收款說明（識別碼/電話）'],
    ['AlipayHK_Info', 'AlipayHK 收款說明']
  ];

  const qrSlots = [
    { key: 'PayMe_QR_URL', label: 'PayMe 收款碼', url: appSettings.PayMe_QR_URL },
    { key: 'FPS_QR_URL', label: '轉數快 FPS 收款碼', url: appSettings.FPS_QR_URL },
    { key: 'AlipayHK_QR_URL', label: 'AlipayHK 收款碼', url: appSettings.AlipayHK_QR_URL },
    { key: 'GiftBox_Photo_URL', label: '🎁 附送禮盒實拍', url: appSettings.GiftBox_Photo_URL },
    { key: 'Light_Warm_URL', label: '✨ 暖黃光燈飾圖', url: appSettings.Light_Warm_URL },
    { key: 'Light_Rainbow_URL', label: '🌈 夢幻幻彩燈飾圖', url: appSettings.Light_Rainbow_URL }
  ];


  document.getElementById('adminSettingsForm').innerHTML = `
    <h3>網站內容與分類設定（儲存後即時生效）</h3>
    ${fields.map(([k, label]) => `
      <div class="form-group">
        <label>${label}</label>
        <input type="text" id="set_${k}" value="${appSettings[k] || ''}">
      </div>
    `).join('')}

    <div style="background:#fbf6ee; border:1px solid #e5c384; padding:14px; border-radius:10px; margin-bottom:14px;">
      <strong style="color:#234721;">🎬 首頁 IG Reels / YouTube 精選影片（最多 3 個，電腦版橫排顯示）</strong>
      <div class="form-group" style="margin-top:8px;">
        <label>影片 1 網址（貼上 IG Reels 或 YouTube 連結）</label>
        <input type="text" id="vid_url_1" value="${existingUrls[0] || ''}" placeholder="https://instagram.com...">
      </div>
      <div class="form-group">
        <label>影片 2 網址（選填）</label>
        <input type="text" id="vid_url_2" value="${existingUrls[1] || ''}" placeholder="https://instagram.com...">
      </div>
      <div class="form-group" style="margin-bottom:0;">
        <label>影片 3 網址（選填）</label>
        <input type="text" id="vid_url_3" value="${existingUrls[2] || ''}" placeholder="https://instagram.com...">
      </div>
    </div>

    ${tailFields.map(([k, label]) => `
      <div class="form-group">
        <label>${label}</label>
        <input type="text" id="set_${k}" value="${appSettings[k] || ''}">
      </div>
    `).join('')}

    <div style="background:#f4f7f3; border:1px solid #d5e3d2; padding:14px; border-radius:10px; margin-bottom:16px;">
      <strong style="color:#234721;">💳 收款二維碼 QR Code（客人結帳時自動顯示）</strong>
      <div class="photo-slots-grid" style="margin-top:10px; margin-bottom:0;">
        ${qrSlots.map(q => `
          <div class="photo-slot" style="background:#fff;">
            ${q.url ? `<img src="${q.url}" style="object-fit:contain;">` : '<div style="height:90px;line-height:90px;color:#aaa;">未上載</div>'}
            <div style="margin-bottom:6px;"><strong>${q.label}</strong></div>
            <label class="btn-outline btn-sm" style="cursor:pointer; display:block; font-size:0.78rem;">
              📤 上載 / 更換 QR
              <input type="file" accept="image/*" class="hidden" onchange="uploadQrPhoto(this, '${q.key}')">
            </label>
          </div>
        `).join('')}
      </div>
    </div>

    <button class="btn-primary full-width" onclick="saveAdminSettings()">儲存網站設定</button>
  `;
}

async function uploadQrPhoto(input, settingKey) {
  const file = input.files[0];
  if (!file) return;
  const slotBox = input.parentElement;
  const origHtml = slotBox.innerHTML;
  slotBox.innerHTML = '<div style="padding:30px 0;color:#2d5a27;font-weight:bold;">⏳ 上載 QR Code 中...</div>';

  try {
    const b64 = await compressImageFile(file, 800, false);
    const data = await postToApi({
      type: 'upload_tree_photo',
      treeId: 'PAYMENT_QRS',
      slotKey: settingKey,
      mimeType: 'image/jpeg',
      base64Data: b64
    });

    if (data.ok) {
      // 如使用 fallback 模式，重新抓取最新設定；否則直接寫入對應的 QR 欄位
      if (data.url) {
        await postToApi({ type: 'save_settings', settings: { [settingKey]: data.url } });
      }
      await fetchInitialData();
      renderAdminSettingsForm();
      alert('✅ 收款 QR Code 已成功上載並更新！');
    }
  } catch (err) {
    alert('❌ 上載失敗：' + err.message);
    slotBox.innerHTML = origHtml;
  }
}

async function saveAdminSettings() {
  const updates = {};
  document.querySelectorAll('[id^="set_"]').forEach(el => {
    updates[el.id.replace('set_', '')] = el.value;
  });

  // 自動將 3 個影片欄位合併儲存，無需手動輸入逗號
  const vUrls = [
    document.getElementById('vid_url_1').value.trim(),
    document.getElementById('vid_url_2').value.trim(),
    document.getElementById('vid_url_3').value.trim()
  ].filter(Boolean);
  updates['Youtube_URL'] = vUrls.join(', ');

  await postToApi({ type: 'save_settings', settings: updates });
  await fetchInitialData();
  alert('✅ 網站設定已儲存並即時更新！');

  ['Products', 'Orders', 'Settings'].forEach(t => document.getElementById(`adminTab${t}`).classList.add('hidden'));
  document.querySelectorAll('.tab-btn').forEach((b, idx) => b.classList.toggle('active', idx === 0));
  document.getElementById('adminTabProducts').classList.remove('hidden');
}

