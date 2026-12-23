#!/usr/bin/env node
/**
 * 游戏库数据同步脚本
 * 数据源：Steam Store 官方公开 API（store.steampowered.com/api/appdetails）
 * 产出：renderer/games.json + mobile/games.json + 本地封面图
 * 用途：只做游戏资讯展示，下载一律跳转 Steam 官方商店页，不托管任何安装包
 *
 * 用法：node scripts/fetch-games.js
 */

const fs = require('fs');
const path = require('path');
const https = require('https');

const ROOT = path.resolve(__dirname, '..');

// 精选国外游戏（appid）——覆盖多种类型，持续维护时在此增删
const APPIDS = [
  // 开放世界 / 动作冒险
  271590,   // GTA V
  1174180,  // 荒野大镖客 2
  1091500,  // 赛博朋克 2077
  1245620,  // 艾尔登法环
  292030,   // 巫师 3
  814380,   // 只狼
  1086940,  // 博德之门 3
  435150,   // 神界：原罪 2
  489830,   // 上古卷轴 5
  377160,   // 辐射 4
  // 独立 / 精品小体量
  413150,   // 星露谷物语
  367520,   // 空洞骑士
  1145360,  // 哈迪斯
  105600,   // 泰拉瑞亚
  1794680,  // 吸血鬼幸存者
  632360,   // 雨中冒险 2
  548430,   // 深岩银河
  588650,   // 死亡细胞
  391540,   // 传说之下
  250900,   // 以撒的结合：重生
  // 生存 / 建造
  322330,   // 饥荒联机版
  264710,   // 深海迷航
  346110,   // 方舟：生存进化
  892970,   // 英灵神殿
  242760,   // 森林
  294100,   // 环世界
  // 射击
  730,      // CS2
  550,      // 求生之路 2
  379720,   // DOOM
  220,      // 半条命 2
  620,      // 传送门 2
  236390,   // 战雷
  // 策略 / 模拟经营
  289070,   // 文明 6
  281990,   // 群星
  1466860,  // 帝国时代 4
  323190,   // 冰汽时代
  457140,   // 缺氧
  255710,   // 城市：天际线
  779340,   // 全面战争：三国
  268500,   // XCOM 2
  // 合作 / 休闲 / 竞速
  1426210,  // 双人成行
  1551360,  // 极限竞速：地平线 5
  227300,   // 欧洲卡车模拟 2
  252950,   // 火箭联盟
  1222670,  // 模拟人生 4
  // 恐怖
  2050650,  // 生化危机 4 重制版
  739630,   // 恐鬼症
  214490,   // 异形：隔离
];

// 官方中文名映射（Steam 接口部分条目只返回英文名，这里补齐展示名）
const ZH_NAMES = {
  271590: '侠盗猎车手 V',
  1174180: '荒野大镖客：救赎 2',
  814380: '只狼：影逝二度 年度版',
  489830: '上古卷轴 5：天际 特别版',
  377160: '辐射 4',
  413150: '星露谷物语',
  367520: '空洞骑士',
  1145360: '哈迪斯',
  105600: '泰拉瑞亚',
  588650: '死亡细胞',
  391540: '传说之下',
  250900: '以撒的结合：重生',
  346110: '方舟：生存进化',
  242760: '森林',
  730: '反恐精英 2',
  550: '求生之路 2',
  379720: '毁灭战士',
  220: '半条命 2',
  620: '传送门 2',
  289070: '文明 6',
  281990: '群星',
  1466860: '帝国时代 4 周年纪念版',
  255710: '城市：天际线',
  268500: '幽浮 2',
  227300: '欧洲卡车模拟 2',
  1222670: '模拟人生 4',
  2050650: '生化危机 4 重制版',
  214490: '异形：隔离',
};

function fetchJSON(url, retries = 3) {  return new Promise((resolve) => {
    const attempt = (n) => {
      https.get(url, { timeout: 20000 }, (res) => {
        if (res.statusCode && res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return https.get(res.headers.location, { timeout: 20000 }, (r2) => {
            let b = '';
            r2.on('data', (c) => (b += c));
            r2.on('end', () => {
              try { resolve(JSON.parse(b)); } catch { resolve(null); }
            });
          }).on('error', () => resolve(null));
        }
        let body = '';
        res.on('data', (c) => (body += c));
        res.on('end', () => {
          try { resolve(JSON.parse(body)); } catch { resolve(null); }
        });
      }).on('error', () => {
        if (n > 0) setTimeout(() => attempt(n - 1), 1500);
        else resolve(null);
      });
    };
    attempt(retries);
  });
}

function download(url, dest, retries = 2) {
  return new Promise((resolve) => {
    const go = (n) => {
      https.get(url, { timeout: 30000 }, (res) => {
        if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
          res.resume();
          return go(n);
        }
        if (res.statusCode !== 200) { res.resume(); return resolve(false); }
        const chunks = [];
        res.on('data', (c) => chunks.push(c));
        res.on('end', () => {
          fs.writeFileSync(dest, Buffer.concat(chunks));
          resolve(true);
        });
      }).on('error', () => {
        if (n > 0) setTimeout(() => go(n - 1), 1200);
        else resolve(false);
      });
    };
    go(retries);
  });
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function main() {
  const seen = new Set();
  const ids = APPIDS.filter((id) => {
    if (seen.has(id)) return false;
    seen.add(id);
    return true;
  });

  const outDirDesktop = path.join(ROOT, 'renderer', 'assets', 'games');
  const outDirMobile = path.join(ROOT, 'mobile', 'assets', 'games');
  fs.mkdirSync(outDirDesktop, { recursive: true });
  fs.mkdirSync(outDirMobile, { recursive: true });

  // 读入上一次的数据作为基底：抓取失败的条目沿用旧数据，避免限流把线上库清空
  const oldJsonPath = path.join(ROOT, 'renderer', 'games.json');
  const prevMap = new Map();
  if (fs.existsSync(oldJsonPath)) {
    try {
      const old = JSON.parse(fs.readFileSync(oldJsonPath, 'utf8'));
      (old.games || []).forEach((g) => prevMap.set(g.appid, g));
      console.log(`已有数据 ${prevMap.size} 款，本次以增量为准`);
    } catch { /* 旧文件损坏则忽略 */ }
  }

  const games = [];
  let ok = 0, fail = 0, kept = 0;

  for (const id of ids) {
    const url = `https://store.steampowered.com/api/appdetails?appids=${id}&cc=cn&l=schinese`;
    let json = await fetchJSON(url);
    let node = json && json[String(id)];

    // 接口偶发 503 / 空响应：退避重试一次
    if (!node || !node.success) {
      await sleep(3000);
      json = await fetchJSON(url);
      node = json && json[String(id)];
    }

    if (!node || !node.success || !node.data) {
      if (prevMap.has(id)) {
        games.push(prevMap.get(id));
        kept++;
        console.log(`  ⚠ ${id}  抓取失败，沿用旧数据`);
      } else {
        console.log(`  ✗ ${id}  无数据（可能国区不可见）`);
        fail++;
      }
      await sleep(2000);
      continue;
    }
    const d = node.data;
    if (d.type !== 'game') {
      console.log(`  - ${id}  非游戏类型，跳过`);
      await sleep(600);
      continue;
    }

    const price = d.is_free ? '免费开玩' : (d.price_overview ? d.price_overview.final_formatted : '国区暂无');
    const genres = (d.genres || []).map((g) => g.description);
    const coverPath = path.join(outDirDesktop, `${id}.jpg`);
    const cached = fs.existsSync(coverPath) && fs.statSync(coverPath).size > 5000;
    let hasCover = cached;
    if (!cached && d.header_image) {
      hasCover = await download(d.header_image, coverPath);
    }

    const steamName = d.name;
    const zhName = ZH_NAMES[id];
    games.push({
      appid: id,
      name: zhName || steamName,
      nameEn: zhName ? steamName : '',
      dev: (d.developers || []).join(' / ') || '未知',
      pub: (d.publishers || []).join(' / ') || '',
      // 详情页横滑截图（用官方缩略图外链，不占安装包体积）
      shots: (d.screenshots || []).slice(0, 4).map((s) => s.thumbnail || s.path_thumbnail || '').filter(Boolean),
      desc: (d.short_description || '').replace(/\s+/g, ' ').trim().slice(0, 190),
      genres,
      release: (d.release_date && d.release_date.date) || '',
      price,
      isFree: !!d.is_free,
      cover: hasCover ? `assets/games/${id}.jpg` : '',
      link: `https://store.steampowered.com/app/${id}`,
      // 用于按热度排序（Steam 未公开销量，用推荐总数近似）
      weight: (d.recommendations && d.recommendations.total) || 0,
    });
    ok++;
    console.log(`  ✓ ${zhName || steamName}  ${price}${cached ? '（封面缓存）' : ''}`);
    await sleep(2600);
  }

  // 兜底：这一轮一条都没抓到（典型是接口限流/断网），保留原数据直接退出，绝不覆盖
  if (games.length === 0) {
    console.error('\n本轮抓取全部失败（接口可能限流），保留原有数据，未做任何写入。');
    process.exit(0);
  }

  // 复制封面到 mobile
  for (const g of games) {
    if (!g.cover) continue;
    const src = path.join(outDirDesktop, `${g.appid}.jpg`);
    const dst = path.join(outDirMobile, `${g.appid}.jpg`);
    if (fs.existsSync(src)) fs.copyFileSync(src, dst);
  }

  const payload = {
    updated: new Date().toISOString().slice(0, 10),
    source: 'Steam Store 官方公开 API',
    note: '仅展示资讯，点击前往 Steam 官方商店页下载',
    count: games.length,
    games,
  };

  fs.writeFileSync(path.join(ROOT, 'renderer', 'games.json'), JSON.stringify(payload, null, 2));
  fs.writeFileSync(path.join(ROOT, 'mobile', 'games.json'), JSON.stringify(payload, null, 2));
  // 同时产出 JS 包装版：file:// 协议下 fetch 本地 json 会被拦截，用 script 引入最稳
  const jsBody = '/* 自动生成，请勿手改。运行 node scripts/fetch-games.js 更新 */\nwindow.GAMES_DATA = ' +
    JSON.stringify(payload) + ';\n';
  fs.writeFileSync(path.join(ROOT, 'renderer', 'games.js'), jsBody);
  fs.writeFileSync(path.join(ROOT, 'mobile', 'games.js'), jsBody);

  console.log(`\n完成：抓取成功 ${ok}，沿用旧数据 ${kept}，无法获取 ${fail}，共入库 ${games.length} 款`);
  console.log(`数据文件：renderer/games.{json,js}, mobile/games.{json,js}`);
}

main().catch((e) => {
  console.error('抓取失败：', e);
  process.exit(1);
});
