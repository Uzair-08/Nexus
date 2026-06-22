async function test() {
    try {
        const res = await fetch('http://localhost:8080/api/auth/login', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ email: 'ubaig4567@gmail.com', password: '123456' })
        });
        const data = await res.json();
        const token = data.token;
        console.log('Login success');

        const headers = { 'Authorization': 'Bearer ' + token };

        const walletsRes = await fetch('http://localhost:8080/api/wallets', { headers });
        const wallets = await walletsRes.json();
        const userW = wallets.filter(w => !w.systemWallet);
        console.log('User wallets:', userW.map(w => w.id));

        const ratesRes = await fetch('http://localhost:8080/api/trades/oracle/rates?base=USD', { headers });
        const ratesData = await ratesRes.json();
        const usdRates = ratesData.rates || {};
        console.log('USD Rates:', Object.keys(usdRates).length > 0 ? 'Loaded' : 'Empty');

        const ledgerPromises = userW.map(wallet => 
            fetch('http://localhost:8080/api/ledger/wallet/' + wallet.id + '?page=0&size=100', { headers })
                .then(r => r.json())
                .then(r => r.content || [])
        );
        const ledgersArray = await Promise.all(ledgerPromises);
        const allLedgers = ledgersArray.flat().sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        console.log('Total ledger entries:', allLedgers.length);

        const currentBalances = {};
        userW.forEach(w => { currentBalances[w.id] = parseFloat(w.availableBalance); });

        const chartDataArr = [];
        let currentUsd = 0;
        for (const w of userW) {
            const rate = usdRates[w.currency] || 1;
            currentUsd += currentBalances[w.id] / rate;
        }
        chartDataArr.push({
            fullDate: Date.now(),
            value: parseFloat(currentUsd.toFixed(2))
        });

        allLedgers.forEach(l => {
            const d = new Date(l.createdAt);
            const amount = parseFloat(l.amount);
            if (l.entryType === 'CREDIT') {
                currentBalances[l.walletId] -= amount;
            } else {
                currentBalances[l.walletId] += amount;
            }

            let totalUsd = 0;
            for (const [wid, bal] of Object.entries(currentBalances)) {
                const wallet = userW.find(wl => wl.id === parseInt(wid));
                const rate = usdRates[wallet?.currency || 'USD'] || 1;
                totalUsd += bal / rate;
            }
            
            chartDataArr.push({ 
                fullDate: d.getTime(), 
                value: parseFloat(totalUsd.toFixed(2)) 
            });
        });

        chartDataArr.reverse();
        console.log('Chart Data Length:', chartDataArr.length);
        if (chartDataArr.length > 0) {
            console.log('First point:', chartDataArr[0]);
            console.log('Last point:', chartDataArr[chartDataArr.length - 1]);
        }

        // simulate filtering for 30M
        const limitDate = new Date();
        limitDate.setMinutes(limitDate.getMinutes() - 30);
        const limitTime = limitDate.getTime();
        const filtered = chartDataArr.filter(d => d.fullDate >= limitTime);
        console.log('Filtered for 30M:', filtered.length);

    } catch (e) {
        console.error('Error:', e.message);
    }
}
test();
