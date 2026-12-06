# Naira Tap

Set your price in naira. Your customer pays with the token they already hold.

Naira Tap is an Android app for small shops that want to take crypto without doing the maths. The shop types a price in NGN (or USD, GHS, KES) and picks which tokens it accepts. The app shows a Solana Pay code. The customer scans it, connects their wallet with Mobile Wallet Adapter, and picks a token. Naira Tap quotes the exact amount from live CoinGecko prices, checks that the token has enough real liquidity for the shop to sell it, locks the rate for 60 seconds, and the customer signs the transfer in their wallet. The shop's phone buzzes and shows a notification when the payment lands on chain.

Built from 1 Dec 2026 for the Long Tail hackathon (CoinGecko API x Superteam, Seeker Mobile Apps track).

## Who it is for

A market stall, a provisions shop, a barber. They think in naira and need a price that is right at the moment of payment. Their customers hold SOL, USDC, SKR or a meme token, not naira. Today the shop has to look up a price, do the sum on a calculator, and hope the token can be sold later. Naira Tap does all three on the phone in the shop's hand.

## What works

- Merchant mode: number pad price entry in NGN, USD, GHS or KES; accepted token list; shop name and payout wallet saved on the phone.
- Solana Pay code: a standard `solana:` transfer request with a fresh reference key, drawn as a QR code.
- Customer mode: camera QR scan (or "Customer pays on this phone" for one-phone checkout), MWA wallet connect, live quote per token, wallet balances, 60 second rate lock with countdown.
- Liquidity check: each token's top pools against SOL, USDC or USDT must hold at least $10,000, and the payment must be under 2% of the deepest pool. Tokens that fail are refused with a plain reason.
- Payment: the customer signs one transaction in their wallet (MWA `signAndSendTransactions`): a transfer that carries the Solana Pay reference key, plus a memo with the quote.
- Detection: the shop's screen polls Solana RPC for the reference key every 3 seconds, reads the amount received, buzzes, and posts a local notification. It then values what arrived at the live CoinGecko price.
- Haptics on every key press, token pick, refusal, and payment.
- If the wallet session ends or the wallet is too slow to send, nothing is paid and the app asks you to try again.

## Honest limits

- It runs on **devnet**. The customer pays with devnet test tokens: devnet SOL, a test USDC mint, and test mints for SKR, BONK and JOB. Each test token is priced as the real mainnet token, so every price and pool figure on screen is a real CoinGecko number.
- The shop receives the token the customer paid with. On mainnet this would route through a swap to USDC. That swap is not built.
- Seeker Genesis Token checks are not built.

## How CoinGecko API is used

The app never holds an API key. It calls one small proxy we control (`proxy/`, deployed on Vercel at https://naira-tap-proxy.vercel.app). The proxy holds `COINGECKO_API_KEY` and calls CoinGecko. Without a key it falls back to the keyless public API, with the same data.

One request, `GET /api/quote?vs=ngn&amount=5000&tokens=<mint>[:<coingeckoId>],...`, returns everything a checkout needs. Behind it the proxy calls:

| Endpoint | Used for |
|---|---|
| `/simple/price?ids=solana,usd-coin,seeker&vs_currencies=ngn,usd` | Listed coins priced straight in the shop's currency |
| `/onchain/simple/networks/solana/token_price/{addresses}` | Long-tail SPL tokens priced by mint (BONK and JOB here, any SPL token in general) |
| `/exchange_rates` | Converting onchain USD prices into NGN, GHS or KES |
| `/onchain/networks/solana/tokens/{address}/pools` | The liquidity check: top pools, reserve in USD, DEX, 24h volume |

Only pools against SOL, USDC or USDT count toward liquidity, because a pool against an unknown token can show a huge fake reserve.

Responses are cached in the proxy (prices 30 s, pools 5 min, exchange rates 10 min) and at the Vercel edge for 15 s. Payment detection reads Solana RPC only, never CoinGecko. Every screen that shows CoinGecko data shows "Data by CoinGecko API", linked to https://www.coingecko.com/en/api.

## How Solana Mobile is used

- Scaffolded with `npx solana-mobile@latest create` from the `expo-web3js-minimal` template (Expo, React Native, web3.js).
- Mobile Wallet Adapter through `@wallet-ui/react-native-web3js`: connect, then `signAndSendTransactions` for the payment. The template's sign-in, sign-message and send-transaction checks are kept under "Wallet tools".
- Solana Pay transfer requests with a reference key, created and read in `lib/solana-pay.ts`.
- Phone features: camera QR scanning (`expo-camera`), haptics (`expo-haptics`), local notifications when a payment lands (`expo-notifications`).
- SKR, the Seeker token, is an accepted token, priced live from CoinGecko.

## Screenshots

| Charge | Payment code | Pay | Paid |
|---|---|---|---|
| ![Charge screen with number pad and accepted tokens](docs/screenshots/1-charge.png) | ![Solana Pay QR code waiting for payment](docs/screenshots/2-payment-code.png) | ![Live CoinGecko quote per token with liquidity check and rate lock](docs/screenshots/3-pay-quote.png) | ![Payment received with value at the live price](docs/screenshots/4-payment-received.png) |

All four are from the release APK on an Android emulator, paying with the Solana Mobile mock wallet on devnet.

## Try it from the APK

1. Install the APK from the [GitHub release](https://github.com/G-ojies/naira-tap/releases/tag/v1.0.0-devnet) ([direct download](https://github.com/G-ojies/naira-tap/releases/download/v1.0.0-devnet/naira-tap-v1.0.0-devnet.apk)) on an Android phone (arm64) or emulator (x86_64).
2. Install a Mobile Wallet Adapter wallet and switch it to **devnet**. Get devnet SOL from https://faucet.solana.com.
3. Open Naira Tap, tap **Connect wallet**, approve in the wallet.
4. Tap **Charge a customer**, type a price (for example 4500), tap **Create payment code**.
5. Tap **Customer pays on this phone** (or scan the code from a second phone with **Scan to pay**).
6. Pick SOL, tap **Pay**, approve in the wallet. The shop screen switches to **Payment received** and the phone shows a notification.

Paying with SOL works from any devnet wallet. USDC, SKR, BONK and JOB on devnet are test mints we created (listed in `constants/tokens.ts`), so a fresh wallet will not hold them; the app shows "not enough" for those. To see a refusal, charge a large amount such as ₦7,000,000: BONK and JOB are refused because the payment would be too big for their pools.

By default, payments go to a demo shop wallet on devnet. Under **Paid into** the shop can switch to its own connected wallet or type an address.

## Setup (build from source)

Needs Node 22, JDK 17, and the Android SDK.

```bash
npm install
cp .env.example .env      # only the proxy uses the key
npm run android           # builds a dev client and starts Metro
```

The app reads the proxy URL from `EXPO_PUBLIC_PROXY_URL` and defaults to the deployed proxy.

Release APK:

```bash
npx expo prebuild -p android
cd android && ./gradlew assembleRelease
```

### Proxy

```bash
cd proxy
vercel link
vercel env add COINGECKO_API_KEY   # production and preview
vercel deploy --prod
```

`MIN_LIQUIDITY_USD` (default 10000) sets the liquidity floor.

### Pay a request from the command line

`scripts/pay-request.ts` pays a Naira Tap link from a keypair file on devnet, using the same code as the app. Handy for testing the shop side with one phone.

```bash
npx tsx scripts/pay-request.ts '<solana:... link>' SOL ~/path/to/devnet-keypair.json
```

## License

Apache 2.0 (from the template), see `LICENSE`.
