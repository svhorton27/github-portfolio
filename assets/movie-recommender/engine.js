/* MovieLens content retrieval. No external dependencies. */
const MovieEngine = (() => {
  const stop = new Set("a an and are as at be been but by for from had has have he her his i in is it its me my not of on or our she so than that the their them then there these they this to too us was we were what when where which who will with would you your".split(" "));
  function csv(text) {
    const rows=[]; let row=[], field="", quoted=false;
    text=text.replace(/^\uFEFF/,"");
    for(let i=0;i<text.length;i++){
      const c=text[i];
      if(quoted){if(c==='"'&&text[i+1]==='"'){field+='"';i++;}else if(c==='"')quoted=false;else field+=c;}
      else if(c==='"'&&field==="")quoted=true;
      else if(c===','){row.push(field);field="";}
      else if(c==='\n'){row.push(field.replace(/\r$/,""));rows.push(row);row=[];field="";}
      else field+=c;
    }
    if(quoted)throw Error("Unclosed CSV quote");
    if(field||row.length){row.push(field.replace(/\r$/,""));rows.push(row);}
    const header=rows.shift()||[];
    return rows.filter(r=>r.some(Boolean)).map(r=>Object.fromEntries(header.map((h,i)=>[h,r[i]??""])));
  }
  function tokens(s){return String(s).toLowerCase().replace(/[|/\-]/g," ").replace(/[^a-z\s]/g,"").split(/\s+/).filter(t=>t.length>1&&!stop.has(t));}
  function load(moviesText,tagsText,ratingsText=""){
    const movies=csv(moviesText).map(r=>({id:Number(r.movieId),title:r.title,genres:r.genres}));
    const tags=csv(tagsText).map(r=>({id:Number(r.movieId),tag:r.tag,t:Number(r.timestamp)}));
    const ratings=ratingsText?csv(ratingsText).map(r=>({user:Number(r.userId),id:Number(r.movieId),rating:Number(r.rating),t:Number(r.timestamp)})):[];
    if(!movies.length||movies.some(m=>!Number.isFinite(m.id)||!m.title||!m.genres)||new Set(movies.map(m=>m.id)).size!==movies.length)throw Error("Invalid movies.csv: expected unique movieId, title, genres");
    if(tags.some(t=>!Number.isFinite(t.id)||!Number.isFinite(t.t)||typeof t.tag!=="string"))throw Error("Invalid tags.csv");
    if(ratings.some(r=>!Number.isFinite(r.id)||!Number.isFinite(r.user)||!Number.isFinite(r.t)||!(r.rating>=.5&&r.rating<=5)))throw Error("Invalid ratings.csv");
    return {movies,tags,ratings};
  }
  function build(movies,tags,useTags=true){
    const grouped=new Map();
    if(useTags)for(const t of tags){if(!grouped.has(t.id))grouped.set(t.id,[]);grouped.get(t.id).push(t.tag);}
    const counts=movies.map(m=>{const v=new Map();for(const token of tokens((m.genres==="(no genres listed)"?"":m.genres)+" "+(grouped.get(m.id)||[]).join(" ")))v.set(token,(v.get(token)||0)+1);return v;});
    const df=new Map();for(const v of counts)for(const t of v.keys())df.set(t,(df.get(t)||0)+1);
    const vectors=counts.map(v=>{let norm=0;for(const [t,n] of v){const w=n*(Math.log((1+movies.length)/(1+df.get(t)))+1);v.set(t,w);norm+=w*w;}norm=Math.sqrt(norm);if(norm)for(const [t,w] of v)v.set(t,w/norm);return v;});
    const index=new Map(movies.map((m,i)=>[m.id,i]));
    const postings=new Map();vectors.forEach((v,i)=>{for(const [t,w] of v){if(!postings.has(t))postings.set(t,[]);postings.get(t).push([i,w]);}});
    function rank(seedId,k=10,exclude=new Set(),includeZero=false){
      const qi=index.get(seedId);if(qi===undefined)return [];
      const q=vectors[qi], scores=new Map();
      for(const [t,w] of q)for(const [i,v] of postings.get(t)||[])scores.set(i,(scores.get(i)||0)+w*v);
      const candidates=includeZero?movies.map((m,i)=>[i,scores.get(i)||0]):[...scores];
      return candidates.filter(([i,s])=>movies[i].id!==seedId&&!exclude.has(movies[i].id)&&(includeZero||s>0)).sort((a,b)=>b[1]-a[1]||movies[a[0]].id-movies[b[0]].id).slice(0,k).map(([i,score])=>({...movies[i],score,terms:[...vectors[i].keys()].filter(t=>q.has(t)).sort((a,b)=>q.get(b)*vectors[i].get(b)-q.get(a)*vectors[i].get(a)).slice(0,5)}));
    }
    return {rank,vocabulary:df.size};
  }
  function evaluate(data,k=10){
    const sorted=data.ratings.map(r=>r.t).sort((a,b)=>a-b);
    if(sorted.length<10)throw Error("ratings.csv required for evaluation");
    const cutoff=sorted[Math.floor(sorted.length*.8)];
    const train=data.ratings.filter(r=>r.t<cutoff),test=data.ratings.filter(r=>r.t>=cutoff);
    const known=new Set(train.map(r=>r.id)), movies=data.movies.filter(m=>known.has(m.id));
    const metadata=data.tags.filter(t=>t.t<cutoff);
    const models=[build(movies,[],false),build(movies,metadata,true)];
    const pop=new Map();for(const r of train)if(r.rating>=4)pop.set(r.id,(pop.get(r.id)||0)+1);
    const popular=movies.slice().sort((a,b)=>(pop.get(b.id)||0)-(pop.get(a.id)||0)||a.id-b.id);
    const history=new Map(),future=new Map();
    for(const r of train){if(!history.has(r.user))history.set(r.user,[]);history.get(r.user).push(r);}
    for(const r of test){if(r.rating>=4&&known.has(r.id)){if(!future.has(r.user))future.set(r.user,[]);future.get(r.user).push(r.id);}}
    const totals=Array.from({length:3},()=>({precision:0,recall:0,ndcg:0,hit:0,coverage:new Set()}));let users=0;
    for(const [u,targets] of future){
      const h=history.get(u)||[],seen=new Set(h.map(r=>r.id)),seed=h.filter(r=>r.rating>=4&&known.has(r.id)).sort((a,b)=>b.t-a.t||b.id-a.id)[0];
      const relevant=new Set(targets.filter(id=>!seen.has(id)));
      if(!seed||!relevant.size)continue;
      const lists=[popular.filter(m=>!seen.has(m.id)).slice(0,k),...models.map(m=>m.rank(seed.id,k,seen,true))];
      users++;
      lists.forEach((list,i)=>{let hits=0,dcg=0;list.forEach((m,j)=>{totals[i].coverage.add(m.id);if(relevant.has(m.id)){hits++;dcg+=1/Math.log2(j+2);}});let ideal=0;for(let j=0;j<Math.min(k,relevant.size);j++)ideal+=1/Math.log2(j+2);totals[i].precision+=hits/k;totals[i].recall+=hits/relevant.size;totals[i].ndcg+=dcg/ideal;totals[i].hit+=Number(hits>0);});
    }
    if(!users)throw Error("No eligible evaluation users");
    return {cutoff:new Date(cutoff*1000).toISOString(),train:train.length,test:test.length,catalog:movies.length,users,tagApplications:metadata.length,k,metrics:totals.map((x,i)=>({model:["Popularity","Genre only","Genre + tags"][i],precision:x.precision/users,recall:x.recall/users,ndcg:x.ndcg/users,hit:x.hit/users,coverage:x.coverage.size/movies.length}))};
  }
  return {csv,load,build,evaluate};
})();
