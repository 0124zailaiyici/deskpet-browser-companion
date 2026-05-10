import { DeskPetWidget } from "./components";

const featureList = [
  "默认右下角悬浮，可自由拖拽并自动限制在视口内",
  "点击互动、喂食成长、心情衰减与阶段称呼切换",
  "随机气泡、困困待机、轻音效与静音开关",
  "组件独立封装，后续可直接嵌入其他 React 页面",
];

const foodList = ["饼干", "草莓", "小鱼干"];

export default function App() {
  return (
    <>
      <main className="app-shell">
        <section className="hero-card">
          <p className="eyebrow">Browser Desk Pet V1</p>
          <h1>软萌团子兽，住进网页右下角。</h1>
          <p className="lead">
            这是一个基于 React + Vite 的浏览器桌宠演示页。V1
            先把“能玩起来”的互动手感跑通，后续可以继续替换正式美术、补充更多动作与养成玩法。
          </p>

          <div className="hero-grid">
            <article className="info-panel">
              <h2>这版已经包含</h2>
              <ul>
                {featureList.map((feature) => (
                  <li key={feature}>{feature}</li>
                ))}
              </ul>
            </article>

            <article className="info-panel accent">
              <h2>试玩提示</h2>
              <p>点点它会开心，拖一拖会撒娇，喂点吃的会长大。</p>
              <div className="pill-row">
                {foodList.map((food) => (
                  <span key={food} className="pill">
                    {food}
                  </span>
                ))}
              </div>
              <p className="tiny-note">
                刷新页面后状态会重置，这一版不做本地存档。
              </p>
            </article>
          </div>
        </section>
      </main>

      <DeskPetWidget />
    </>
  );
}
