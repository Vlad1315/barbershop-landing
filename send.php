<?php
/**
 * Обробник заявок з лендингу → повідомлення в Telegram.
 *
 * Налаштування (на хостингу):
 *   1. Створіть бота через @BotFather і отримайте токен.
 *   2. Дізнайтеся свій chat_id (наприклад, через @userinfobot).
 *   3. Пропишіть їх у config.php (див. config.example.php) — НЕ в цей файл.
 */

declare(strict_types=1);

header('Content-Type: application/json; charset=utf-8');

function respond(int $code, array $payload): void
{
    http_response_code($code);
    echo json_encode($payload, JSON_UNESCAPED_UNICODE);
    exit;
}

if ($_SERVER['REQUEST_METHOD'] !== 'POST') {
    respond(405, ['ok' => false, 'error' => 'Method not allowed']);
}

$configFile = __DIR__ . '/config.php';
if (!is_file($configFile)) {
    respond(500, ['ok' => false, 'error' => 'Не знайдено config.php']);
}
$config = require $configFile;

// --- Отримуємо дані (JSON або звичайна форма) ---
$raw = file_get_contents('php://input');
$data = json_decode($raw ?: '', true);
if (!is_array($data)) {
    $data = $_POST;
}

$clean = static fn($value): string => trim(strip_tags((string)($value ?? '')));

$name    = $clean($data['name'] ?? '');
$phone   = $clean($data['phone'] ?? '');
$service = $clean($data['service'] ?? '');
$master  = $clean($data['master'] ?? 'Будь-який');
$date    = $clean($data['date'] ?? '');
$time    = $clean($data['time'] ?? '');

// --- Валідація ---
$errors = [];
if (mb_strlen($name) < 2)                                   $errors[] = 'name';
if (strlen(preg_replace('/\D/', '', $phone)) !== 12)        $errors[] = 'phone';
if ($service === '')                                        $errors[] = 'service';
if (!preg_match('/^\d{4}-\d{2}-\d{2}$/', $date))            $errors[] = 'date';
if (!preg_match('/^\d{2}:\d{2}$/', $time))                  $errors[] = 'time';

if ($errors) {
    respond(422, ['ok' => false, 'error' => 'Некоректні поля: ' . implode(', ', $errors)]);
}

// --- Захист від спаму: не частіше 1 заявки на 30 с з однієї IP ---
$ipKey = sys_get_temp_dir() . '/lead_' . md5($_SERVER['REMOTE_ADDR'] ?? 'unknown');
if (is_file($ipKey) && time() - (int)file_get_contents($ipKey) < 30) {
    respond(429, ['ok' => false, 'error' => 'Забагато заявок, спробуйте за хвилину']);
}
file_put_contents($ipKey, (string)time());

// --- Формуємо повідомлення ---
$esc = static fn(string $s): string => htmlspecialchars($s, ENT_QUOTES, 'UTF-8');
$dateHuman = date('d.m.Y', strtotime($date));

$message = "💈 <b>Нова заявка на запис</b>\n\n"
         . "👤 Ім'я: {$esc($name)}\n"
         . "📞 Телефон: {$esc($phone)}\n"
         . "✂️ Послуга: {$esc($service)}\n"
         . "🧑‍🎨 Майстер: {$esc($master)}\n"
         . "📅 Дата: {$dateHuman} о {$esc($time)}";

// --- Відправляємо в Telegram ---
$url = "https://api.telegram.org/bot{$config['telegram_token']}/sendMessage";

$ch = curl_init($url);
curl_setopt_array($ch, [
    CURLOPT_POST           => true,
    CURLOPT_RETURNTRANSFER => true,
    CURLOPT_TIMEOUT        => 10,
    CURLOPT_POSTFIELDS     => [
        'chat_id'    => $config['telegram_chat_id'],
        'text'       => $message,
        'parse_mode' => 'HTML',
    ],
]);
$result = curl_exec($ch);
$httpCode = curl_getinfo($ch, CURLINFO_HTTP_CODE);
curl_close($ch);

if ($result === false || $httpCode !== 200) {
    respond(502, ['ok' => false, 'error' => 'Не вдалося відправити в Telegram']);
}

// --- Додатково зберігаємо заявку в CSV (відкривається в Excel) ---
$csv = __DIR__ . '/leads.csv';
$isNew = !is_file($csv);
$fh = fopen($csv, 'a');
if ($fh) {
    if ($isNew) {
        fwrite($fh, "\xEF\xBB\xBF"); // BOM, щоб Excel коректно показав кирилицю
        fputcsv($fh, ['Створено', "Ім'я", 'Телефон', 'Послуга', 'Майстер', 'Дата', 'Час'], ';');
    }
    fputcsv($fh, [date('Y-m-d H:i'), $name, $phone, $service, $master, $date, $time], ';');
    fclose($fh);
}

respond(200, ['ok' => true]);
