// 路径数据：通过 ES 模块直接导入 JSON，消除 fetch 依赖。
// 无论 dev server、preview、还是直接打开 dist/index.html 都能正常工作。
import path1 from './paths/path1.json'
import path2 from './paths/path2.json'
import path3 from './paths/path3.json'
import path4 from './paths/path4.json'
import path5 from './paths/path5.json'

export const PATH_RAWS = [path1, path2, path3, path4, path5]
