import { chromium } from "playwright-core";
import Browserbase from "@browserbasehq/sdk";

const bb = new Browserbase({
  apiKey: process.env.BROWSERBASE_API_KEY,
});

// Search google for a keyword and extract ranking results for a target domain

export async function rankTracker(keyword,targetDomain){
    let browser;
    try {
        // 1.Initialize Browserbase session & Connect Playwright
        const session = await bb.sessions.create({browserSettings:{blockAds:true}});
        browser = await chromium.connectOverCDP(session.connectUrl);
        const page = browser.contexts()[0].pages()[0];
        page.setDefaultNavigationTimeout(45000);

        // 2. Initial google visit and consent handling
        await page.goto("https://www.google.com",{waitUntil:"networkidle"});
        try {
            const btn = await page.$('button[id="L2AGLb"],form[action*="consent"] button');
            if(btn){
                await btn.click();
                await page.waitForTimeout(1500);
            }
        } catch {}

        let found = null, allResults = [];
        const cleanTarget = targetDomain.replace("www.","").toLowerCase();

        // 3. Search loop: up to 5 pages
        for(let gpage=0;gpage<5;gpage++){
            await page.goto(
                `https://www.google.com/search?q=${encodeURIComponent(keyword)}&start=${gpage*10}&num=10&hl=en&gl=us`,
                {waitUntil:"networkidle"}
            );

            let pageResults = [];
            try {
                await page.waitForSelector('a[jsname="UWckNb"]',{timeout:8000});
                await page.waitForTimeout(1000);

                // Collect raw anchor data from DOM
                const rawAnchors = await page.evaluate(()=> {
                    return Array.from(document.querySelectorAll('a[jsname="UWckNb"]')).map(a => {
                        const h3 = a.querySelector('h3');
                        if(!h3) return null;
                        let snippet = '';
                        let el = a.parentElement;
                        for(let j=0;j<8&&el;j++,el=el.parentElement){
                            const lines=(el.innerText||'').split('\n').filter(l=>l.length>40&&!l.includes(h3.innerText.substring(0,20)));
                            if(lines.length){snippet=lines[0].trim().substring(0,300);break;}
                        }
                        return { href: a.getAttribute('href'), title: h3.innerText.trim(), snippet };
                    }).filter(Boolean);
                });

                console.log(`Page ${gpage+1}: found ${rawAnchors.length} raw anchors`);

                // Resolve each /goto?url= href to get the real destination URL
                for(const anchor of rawAnchors){
                    try {
                        const absHref = anchor.href.startsWith('http')
                            ? anchor.href
                            : `https://www.google.com${anchor.href}`;

                        // Fetch with no redirect follow to capture Location header
                        const response = await page.request.get(absHref, {maxRedirects: 0}).catch(()=>null);
                        let url = null;

                        if(response){
                            const location = response.headers()['location'];
                            if(location && location.startsWith('http') && !location.includes('google.')){
                                url = location;
                            }
                        }

                        // Fallback: href is already a real URL
                        if(!url && anchor.href.startsWith('http') && !anchor.href.includes('google.')){
                            url = anchor.href;
                        }

                        if(!url) continue;

                        let domain;
                        try { domain = new URL(url).hostname.replace('www.',''); } catch { continue; }

                        pageResults.push({ url, domain, title: anchor.title, snippet: anchor.snippet });
                    } catch { continue; }
                }

                console.log(`Page ${gpage+1}: resolved ${pageResults.length} results`);
            } catch (error) {
                console.error(`Page ${gpage+1} extraction error:`, error.message);
            }

            if(!pageResults.length) break;

            // 5. Update global results and check for target match
            for(const r of pageResults){
                r.position = allResults.length+1;
                allResults.push(r);
                if(!found && (r.domain.toLowerCase().includes(cleanTarget) || cleanTarget.includes(r.domain.toLowerCase()))){
                    found = {...r, page: gpage+1};
                }
            }
            if(found) break;
            await page.waitForTimeout(2000+Math.random()*2000);
        }

        // 6. Close browser and build result
        await browser.close();
        const competitors = allResults
            .filter(r => !r.domain.toLowerCase().includes(cleanTarget) && !cleanTarget.includes(r.domain.toLowerCase()))
            .slice(0,10);

        return {
            success: true,
            data: {
                keyword,
                targetDomain,
                position: found?.position || null,
                page: found?.page || null,
                title: found?.title || "",
                snippet: found?.snippet || "",
                competitors,
                totalResultsScanned: allResults.length
            }
        };

    } catch (error) {
        console.error("Rank check error:",error.message);
        if(browser) await browser.close().catch(()=>{});
        return {success: false, error: error.message};
    }
}
