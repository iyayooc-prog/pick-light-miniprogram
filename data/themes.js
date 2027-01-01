/**
 * Native home theme shortcuts; IDs, titles and subtitles mirror the H5 studio
 * catalog (client/src/data/studioData.ts) so shortcuts stay in sync.
 * `coverImage` handles themes whose H5 image filename differs from its id.
 */
module.exports = [
  { id: "french", title: "法式胶片", subtitle: "街角玻璃窗，下午三点的黑咖啡" },
  { id: "chinese", title: "新中式红梅", subtitle: "朱红压黛瓦，静水照眉间" },
  { id: "men-work", title: "男士职场肖像", subtitle: "拒绝证件照式的僵硬摆拍", coverImage: "theme-men.jpg" },
  { id: "couple", title: "双人庭院纪念", subtitle: "把你们日常拌嘴和笑场的样子留下来" },
  { id: "night", title: "电影感夜景", subtitle: "雨停之前，霓虹落在衣领上" },
  { id: "coast", title: "海边度假", subtitle: "落日把白衬衫染成米金色" },
  { id: "garden", title: "春日花园", subtitle: "穿过树冠的太阳，和没梳平的碎发" },
  { id: "work", title: "职场肖像", subtitle: "适合简历、专栏与对外名片" },
];
