# 邻坊

一局可以打完的建造对局。摆下建筑，供给只走邻格，产出决定下一轮能拿到什么。规则和这一版的内容见 [DESIGN.md](DESIGN.md)。

```bash
npm start
```

浏览器打开 http://localhost:4173

打开先看到主菜单：继续上一局、开始新局、声音和动画快慢。对局里右上角「菜单」或 Esc 回到主菜单，回来时从上一个决策点接着打。按键：回车结算，R 旋转，U 收回。

资源点（木头、石头、粘土、煤炭、铁矿等）以卡片形式出现在手牌里，绿色底、写着还能放几座。落点自己选，一种资源可以放好几座，放满为止。

静态页面也可以从 https://wind-flying.github.io/era-factory/ 打开。脚本和样式都用相对路径。

```bash
npm test
```

测试覆盖规则、资源点卡和存档：`tests/rules.test.js`、`tests/node-cards.test.js`、`tests/save.test.js`。
