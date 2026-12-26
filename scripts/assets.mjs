/** @module workarchive/assets — build-time artwork and offline third-party notices. */
import {readFileSync,readdirSync,writeFileSync} from 'node:fs';
import {PNG} from 'pngjs';
const names=['@cubone/react-file-manager','@fontsource/nunito-sans','react-icons','react-collapsed','tiny-warning','i18next','@babel/runtime','react','react-dom','scheduler','modern-tar','fflate'];
const notices=names.map(name=>{
  const dir=`node_modules/${name}`;
  const license=readdirSync(dir).find(file=>/^licen[cs]e(\.md|\.txt)?$/i.test(file));
  if(!license) throw Error(`Missing license: ${name}`);
  const {version}=JSON.parse(readFileSync(`${dir}/package.json`,'utf8'));
  return `${name} ${version}\n${readFileSync(`${dir}/${license}`,'utf8')}`;
});
writeFileSync('dist/THIRD-PARTY-NOTICES.txt',notices.join('\n\n'));
// Validate the source icon without overwriting it during builds.
PNG.sync.read(readFileSync('icon.png'));
