## v1.4.0 · Feedback, replies and optional first-open counting

- Submit feedback by category. Failed sends remain on the same device for a manual retry.
- Keep a per-feedback receipt and check the developer reply on the original device.
- First-open counting is opt-in. It sends one platform, version and random deduplication code after onboarding. Offline sends retry later.
- The privacy text explains that the ledger, photos, amounts and username stay local.

<h1 align="center">GuYu · 谷屿</h1>

<p align="center"><a href="https://jcvictorsun.github.io/GuYu/"><img width="398" src="docs/assets/release-posters/谷屿-1.4.0-更新日志.png" alt="GuYu 1.4.0 release poster"></a></p>

<p align="center"><a href="https://github.com/JCVICTORSUN/GuYu/releases/download/v1.4.0/Guyu-1.4.0-Android.apk"><strong>Download APK</strong></a> &nbsp; · &nbsp; <a href="README.en.md#quick-start"><strong>Quick guide</strong></a> &nbsp; · &nbsp; <a href="README.md"><strong>简体中文</strong></a> &nbsp; · &nbsp; <a href="https://github.com/JCVICTORSUN/GuYu/releases/tag/v1.4.0"><strong>Release notes</strong></a> &nbsp; · &nbsp; <a href="https://jcvictorsun.github.io/GuYu/"><strong>Product page</strong></a></p>

<p align="center">
  <img src="docs/assets/android.svg" height="24" alt="Android 9+">
  <img src="docs/assets/version.svg" height="24" alt="APK 1016 KB">
  <img src="docs/assets/en-local.svg" height="24" alt="Offline · No login">
</p>

**GuYu is a local-first organizer for anime merchandise.** Save photos of badges, acrylic stands and other collectibles, track orders that are still on the way, and see how much you have spent on each series.

The app interface is in Simplified Chinese. This guide pairs the controls with their English meanings. GuYu runs on Android 9+ and as an [installable web app](https://guyu.jcvictor.com/). On iPhone, open the site in Safari and choose Share → Add to Home Screen. Open it from that icon while online once. Your collection works offline, with no account required.

> [!TIP]
> Tap **看示例** on the home screen to explore a separate, read-only collection of nine real items from three series. Tap **退出示例** to return to your own collection.

## v1.3.0 · Characters, preorders and updates

- Filter a series by character. Select multiple items to fill gaps, append names, replace names or move items to another series.
- Record deposits and balances separately. Each payment counts toward its own month. Track shipping after paying the balance.
- Open 我的 → 软件更新 to check for updates. Automatic checks run at most once every 48 hours and can be turned off.

<p align="center">
  <a href="docs/assets/v1.3.0/role-filter.png"><img src="docs/assets/v1.3.0/role-filter.png" width="23%" alt="Filter by character"></a>
  <a href="docs/assets/v1.3.0/batch-edit.png"><img src="docs/assets/v1.3.0/batch-edit.png" width="23%" alt="Batch editing"></a>
  <a href="docs/assets/v1.3.0/preorder.png"><img src="docs/assets/v1.3.0/preorder.png" width="23%" alt="Split payments"></a>
  <a href="docs/assets/v1.3.0/update.png"><img src="docs/assets/v1.3.0/update.png" width="23%" alt="Software updates"></a>
</p>

## Quick start

1. **Set your local name.** Review the privacy notice and terms, then enter a name and follow the three-step tour. The collection and IP library start empty.
2. **Tap ＋ to record a purchase.** Search or create the series under 番剧 / IP. “IP” means a show, franchise or other collection category. Add the item name, purchase price in CNY, order date and arrival status. Photos, the character, purchase channel and notes are optional.
3. **Check outstanding orders.** Tap 待到货 to see fully paid orders that are still on the way. Mark items 已到货 individually or in a batch.
4. **Review spending.** In 统计, pick a year, month or series, then tap 看明细 for the underlying entries. Spending uses each payment date and excludes shipping and fees.

Swipe between 首页 (Home), IP 库 (Library), 统计 (Statistics) and 我的 (Profile), or use the bottom navigation.

<p align="center">
  <a href="docs/assets/01-home.jpg"><img src="docs/assets/01-home.jpg" width="31%" alt="Collection"></a>
  <a href="docs/assets/03-waiting.jpg"><img src="docs/assets/03-waiting.jpg" width="31%" alt="Pending arrivals"></a>
  <a href="docs/assets/05-month.jpg"><img src="docs/assets/05-month.jpg" width="31%" alt="Spending"></a>
</p>

## Quantities and resales

Use 数量 for the number of identical pieces in a purchase. For 15 badges bought together for ¥300, enter 300 as the total. GuYu shows ¥20 per piece and records ¥300 in spending.

Open an item and tap 出谷管理 to record your listings. Set different unit prices and shipping terms on different platforms. All listings for one purchase share its stock. GuYu keeps a local record. You still list and remove the items on the marketplaces yourself.

Tap 记录售出 to enter a sale, or mark a listing sold. Enter the number sold and the total for that sale. Net proceeds equal the merchandise total plus separately collected shipping, less postage paid and fees. You can review sales in 我的 → 出谷管理 by sale date.

For Xianyu sales the app suggests a fee of 0.6% of the merchandise total. Enter the fee from your actual statement when it differs. Tap 恢复自动 to use the estimate again.

In this example, selling four of the fifteen badges for ¥100 leaves eleven. Postage of ¥8 and a fee of ¥0.60 bring the first payout to ¥91.40. The example uses test transactions.

<p align="center">
  <a href="docs/assets/quantity.jpg"><img src="docs/assets/quantity.jpg" width="31%" alt="15 badges at 20 CNY each"></a>
  <a href="docs/assets/checkout.jpg"><img src="docs/assets/checkout.jpg" width="31%" alt="Recording the sale of four badges"></a>
  <a href="docs/assets/partial.jpg"><img src="docs/assets/partial.jpg" width="31%" alt="Eleven badges remaining"></a>
</p>

## Organize your library

Long-press a row in IP 库 or tap 管理. Select one title to rename it. Select several to clear unused entries. If a title has items in your collection or recycle bin, it stays in the library. Review the list before confirming.

<p align="center">
  <a href="docs/assets/ip.png"><img src="docs/assets/ip.png" width="76%" alt="Long-press to manage titles in the IP library"></a>
</p>

## Backups and updates

Under 我的, choose 备份到本地 to export a ZIP that includes your images. Save it somewhere private before uninstalling, clearing storage or changing devices. ZIP backups are unencrypted. Use 从备份恢复 to restore a ZIP on the destination device. This replaces the current collection. A CSV export is for spreadsheets only.

When upgrading from an earlier public release, make a backup and install the official APK over the existing app. Keep the existing installation in place.

[Download Guyu-1.4.0-Android.apk](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.4.0/Guyu-1.4.0-Android.apk) · [SHA-256](https://github.com/JCVICTORSUN/GuYu/releases/download/v1.4.0/SHA256SUMS.txt) · [Build guide](BUILD.md) · [Gallery](GALLERY.md) · [Notices](NOTICE.md)

Developed by **JCVICTOR**. [Report an issue](https://github.com/JCVICTORSUN/GuYu/issues) or [contact the developer](mailto:jcvictorsun@protonmail.com). Please remove personal data before sharing screenshots.
