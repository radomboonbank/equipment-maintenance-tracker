export const affiliationGroups=['ผู้บริหาร อปก','กคก-ส','กถก-ส','กสก-ส','กรก-ส','กบหก'];
export const affiliationNormalize=value=>String(value??'').replace(/[.\s-]/g,'');
export function sameAffiliation(a,b){
 const x=affiliationNormalize(a),y=affiliationNormalize(b);
 return x===y||(['กบหก','กบหกส'].includes(x)&&['กบหก','กบหกส'].includes(y));
}
export function legacyCategoryIndex(key,record={}){
 return Number.isInteger(record.groupIndex)&&record.groupIndex>=0&&record.groupIndex<6?record.groupIndex:Number(String(key).slice(1).split('-')[0]);
}
export function affiliationState(key,record={}){
 const categoryIndex=legacyCategoryIndex(key,record),department=record.row?.[4]||'',category=affiliationGroups[categoryIndex]||'';
 return {department,category,categoryIndex,conflict:record.affiliationMerged!==true&&!sameAffiliation(department,category)};
}
export function affiliationBucket(value){
 const text=String(value||'').trim(),normal=affiliationNormalize(text);
 for(const group of affiliationGroups){
  if(sameAffiliation(text,group))return group;
  if(group!=='ผู้บริหาร อปก'&&group!=='กบหก'&&normal.startsWith(affiliationNormalize(group)))return group;
  if(group==='กบหก'&&normal.startsWith('กบหกส'))return group;
 }
 return text||'ยังไม่ระบุ';
}
export function mergeAffiliation(key,previous,row,decision){
 if(decision!==undefined&&!['department','category','custom'].includes(decision))throw Error('ตัวเลือกสังกัดไม่ถูกต้อง');
 const state=affiliationState(key,previous),nextRow=[...row];
 if(state.conflict&&!decision){
  if(nextRow[4]!==state.department)throw Error('สังกัดกับหมวดเดิมไม่ตรงกัน กรุณาตัดสินใจเลือกค่าก่อนบันทึกสังกัดใหม่');
  return {row:nextRow,groupIndex:state.categoryIndex};
 }
 if(decision==='department')nextRow[4]=state.department;
 if(decision==='category')nextRow[4]=state.category;
 const index=affiliationGroups.indexOf(affiliationBucket(nextRow[4]));
 const result={row:nextRow,groupIndex:index>=0?index:state.categoryIndex,affiliationMerged:true};
 if(previous.affiliationPrevious)result.affiliationPrevious=previous.affiliationPrevious;
 else if(state.conflict)result.affiliationPrevious={department:state.department,category:state.category};
 return result;
}
