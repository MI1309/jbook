'use client';

/**
 * JLPT Mock Exam Engine & Configurations
 * Standar Resmi JLPT (N5 - N1):
 * - Total Skor Maksimal: 180 Poin
 * - Skor Kelulusan (Pass Threshold):
 *   N5: 80 / 180 (Minimal 19 per seksi)
 *   N4: 90 / 180 (Minimal 19 per seksi)
 *   N3: 95 / 180 (Minimal 19 per seksi)
 *   N2: 90 / 180 (Minimal 19 per seksi)
 *   N1: 100 / 180 (Minimal 19 per seksi)
 */

export const JLPT_LEVEL_SPECS = {
    5: {
        level: 5,
        title: 'JLPT N5 (Dasar Pemula)',
        passScore: 80,
        maxScore: 180,
        sectionMinScore: 19,
        durationMinutes: 45, // Full format standard
        miniDurationMinutes: 15,
        sections: [
            {
                id: 'moji_goi',
                title: '文字・語彙 (Moji & Goi)',
                subtitle: 'Karakter Kanji & Kosakata',
                weight: 40,
                questionCount: 15,
            },
            {
                id: 'bunpo',
                title: '文法 (Bunpo)',
                subtitle: 'Tata Bahasa & Pola Kalimat',
                weight: 40,
                questionCount: 10,
            },
            {
                id: 'dokkai',
                title: '読解 (Dokkai)',
                subtitle: 'Pemahaman Bacaan Pendek',
                weight: 40,
                questionCount: 5,
            },
            {
                id: 'choukai',
                title: '聴解 (Choukai)',
                subtitle: 'Pemahaman Mendengar (Audio)',
                weight: 60,
                questionCount: 5,
            },
        ],
    },
    4: {
        level: 4,
        title: 'JLPT N4 (Dasar Lanjutan)',
        passScore: 90,
        maxScore: 180,
        sectionMinScore: 19,
        durationMinutes: 55,
        miniDurationMinutes: 18,
        sections: [
            {
                id: 'moji_goi',
                title: '文字・語彙 (Moji & Goi)',
                subtitle: 'Karakter Kanji & Kosakata',
                weight: 40,
                questionCount: 15,
            },
            {
                id: 'bunpo',
                title: '文法 (Bunpo)',
                subtitle: 'Tata Bahasa & Pola Kalimat',
                weight: 40,
                questionCount: 10,
            },
            {
                id: 'dokkai',
                title: '読解 (Dokkai)',
                subtitle: 'Pemahaman Bacaan',
                weight: 40,
                questionCount: 5,
            },
            {
                id: 'choukai',
                title: '聴解 (Choukai)',
                subtitle: 'Pemahaman Mendengar (Audio)',
                weight: 60,
                questionCount: 5,
            },
        ],
    },
    3: {
        level: 3,
        title: 'JLPT N3 (Menengah)',
        passScore: 95,
        maxScore: 180,
        sectionMinScore: 19,
        durationMinutes: 65,
        miniDurationMinutes: 20,
        sections: [
            {
                id: 'moji_goi',
                title: '文字・語彙 (Moji & Goi)',
                subtitle: 'Karakter Kanji & Kosakata',
                weight: 40,
                questionCount: 15,
            },
            {
                id: 'bunpo',
                title: '文法 (Bunpo)',
                subtitle: 'Tata Bahasa & Ekspresi',
                weight: 40,
                questionCount: 10,
            },
            {
                id: 'dokkai',
                title: '読解 (Dokkai)',
                subtitle: 'Pemahaman Teks Bacaan',
                weight: 40,
                questionCount: 5,
            },
            {
                id: 'choukai',
                title: '聴解 (Choukai)',
                subtitle: 'Pemahaman Mendengar (Audio)',
                weight: 60,
                questionCount: 5,
            },
        ],
    },
    2: {
        level: 2,
        title: 'JLPT N2 (Menengah Atas)',
        passScore: 90,
        maxScore: 180,
        sectionMinScore: 19,
        durationMinutes: 75,
        miniDurationMinutes: 20,
        sections: [
            {
                id: 'moji_goi',
                title: '言語知識 (Goi & Bunpo)',
                subtitle: 'Kosakata & Tata Bahasa Kompleks',
                weight: 60,
                questionCount: 18,
            },
            {
                id: 'dokkai',
                title: '読解 (Dokkai)',
                subtitle: 'Analisis Bacaan Mendalam',
                weight: 60,
                questionCount: 12,
            },
            {
                id: 'choukai',
                title: '聴解 (Choukai)',
                subtitle: 'Pemahaman Mendengar (Audio)',
                weight: 60,
                questionCount: 6,
            },
        ],
    },
    1: {
        level: 1,
        title: 'JLPT N1 (Tingkat Mahir)',
        passScore: 100,
        maxScore: 180,
        sectionMinScore: 19,
        durationMinutes: 80,
        miniDurationMinutes: 20,
        sections: [
            {
                id: 'moji_goi',
                title: '言語知識 (Goi & Bunpo)',
                subtitle: 'Kosakata & Tata Bahasa Tingkat Tinggi',
                weight: 60,
                questionCount: 18,
            },
            {
                id: 'dokkai',
                title: '読解 (Dokkai)',
                subtitle: 'Teks Argumentatif & Opini Lanjutan',
                weight: 60,
                questionCount: 12,
            },
            {
                id: 'choukai',
                title: '聴解 (Choukai)',
                subtitle: 'Pemahaman Mendengar (Audio)',
                weight: 60,
                questionCount: 6,
            },
        ],
    },
};

/**
 * Pertanyaan fallback berstandar ujian jika backend tidak memiliki cukup soal
 */
const MOCK_QUESTION_BANK = {
    5: {
        moji_goi: [
            {
                id: 'n5-g1',
                question: '毎朝、何を（　　）か。',
                underlined: '飲みます',
                subtext: 'Pilih cara baca kanji yang tepat untuk kata di bawah:',
                character: '飲みます',
                options: [
                    { id: 'a', text: 'のみます', is_correct: true },
                    { id: 'b', text: 'よみます', is_correct: false },
                    { id: 'c', text: 'たべます', is_correct: false },
                    { id: 'd', text: 'すみます', is_correct: false },
                ],
                explanation: 'Kanji 「飲」 dibaca の (nomu / nomimasu = minum).',
            },
            {
                id: 'n5-g2',
                question: 'あの（　　）の人はだれですか。',
                underlined: '女',
                subtext: 'Pilih cara baca kanji:',
                character: '女',
                options: [
                    { id: 'a', text: 'おとこ', is_correct: false },
                    { id: 'b', text: 'おんな', is_correct: true },
                    { id: 'c', text: 'こども', is_correct: false },
                    { id: 'd', text: 'ひと', is_correct: false },
                ],
                explanation: 'Kanji 「女」 dibaca おんな (onna = wanita/perempuan).',
            },
            {
                id: 'n5-g3',
                question: 'あした、ともだちと（　　）へ行きます。',
                character: 'やま',
                subtext: 'Pilih penulisan Kanji yang benar untuk 「やま」:',
                options: [
                    { id: 'a', text: '川', is_correct: false },
                    { id: 'b', text: '山', is_correct: true },
                    { id: 'c', text: '木', is_correct: false },
                    { id: 'd', text: '田', is_correct: false },
                ],
                explanation: 'Kata やま (gunung) ditulis dengan kanji 「山」.',
            },
            {
                id: 'n5-g4',
                question: 'へやが（　　）ですから、まどをあけました。',
                subtext: 'Pilih kata yang paling sesuai mengisi bagian kosong:',
                options: [
                    { id: 'a', text: 'あつい', is_correct: true },
                    { id: 'b', text: 'さむい', is_correct: false },
                    { id: 'c', text: 'あかるい', is_correct: false },
                    { id: 'd', text: 'ひろい', is_correct: false },
                ],
                explanation: 'Karena kamar terasa panas (あつい), jendela dibuka.',
            },
            {
                id: 'n5-g5',
                question: 'きのうはとしょかんで２（　　）べんきょうしました。',
                subtext: 'Pilih kata bantu hitung (counter) yang tepat:',
                options: [
                    { id: 'a', text: 'じ', is_correct: false },
                    { id: 'b', text: 'じかん', is_correct: true },
                    { id: 'c', text: 'かい', is_correct: false },
                    { id: 'd', text: 'ふん', is_correct: false },
                ],
                explanation: 'Untuk durasi belajar selama 2 jam, menggunakan ２時間 (にじかん).',
            },
        ],
        bunpo: [
            {
                id: 'n5-b1',
                question: 'わたしはまいあさ７じ（　　）おきます。',
                subtext: 'Pilih partikel yang tepat:',
                options: [
                    { id: 'a', text: 'に', is_correct: true },
                    { id: 'b', text: 'で', is_correct: false },
                    { id: 'c', text: 'を', is_correct: false },
                    { id: 'd', text: 'へ', is_correct: false },
                ],
                explanation: 'Partikel 「に」 digunakan untuk menandai waktu spesifik kegiatan terjadi.',
            },
            {
                id: 'n5-b2',
                question: '日曜日、どこ（　　）行きませんでした。',
                subtext: 'Pilih partikel yang tepat untuk kalimat negatif total:',
                options: [
                    { id: 'a', text: 'へも', is_correct: true },
                    { id: 'b', text: 'でも', is_correct: false },
                    { id: 'c', text: 'にも', is_correct: false },
                    { id: 'd', text: 'をも', is_correct: false },
                ],
                explanation: 'Pola 「どこへも行きませんでした」 berarti "tidak pergi ke mana pun".',
            },
            {
                id: 'n5-b3',
                question: 'すみません、この本を（　　）ください。',
                subtext: 'Pilih bentuk konjugasi kata kerja yang tepat:',
                options: [
                    { id: 'a', text: 'みせて', is_correct: true },
                    { id: 'b', text: 'みせる', is_correct: false },
                    { id: 'c', text: 'みした', is_correct: false },
                    { id: 'd', text: 'みます', is_correct: false },
                ],
                explanation: 'Permintaan sopan menggunakan bentuk ~てください: 見せてください (tolong perlihatkan).',
            },
        ],
        dokkai: [
            {
                id: 'n5-d1',
                passage: '田中さんはまいにち７時におきて、あさごはんをたべます。それからバスでかいしゃへ行きます。かいしゃは８時半からはじまります。田中さんはひる休みにこうえんをさんぽします。５時にしごとがおわって、スーパーでかいものをしてからいえに帰ります。',
                question: '田中さんはしごとのあとで何をしますか。',
                subtext: 'Jawab pertanyaan berdasarkan teks bacaan di atas:',
                options: [
                    { id: 'a', text: 'こうえんをさんぽします', is_correct: false },
                    { id: 'b', text: 'スーパーでかいものをします', is_correct: true },
                    { id: 'c', text: 'バスにのってあさごはんをたべます', is_correct: false },
                    { id: 'd', text: '８時半にいっしょにおきます', is_correct: false },
                ],
                explanation: 'Dalam teks disebutkan: 「５時にしごとがおわって、スーパーでかいものをしてからいえに帰ります」.',
            },
            {
                id: 'n5-d2',
                passage: 'わたしのへやには大きなつくえとベッドがあります。つくえの上にはパソコンと本があります。テレビはありません。わたしはへやで音楽をきくのが好きです。',
                question: 'この人のへやに何がありませんか。',
                subtext: 'Jawab pertanyaan berdasarkan teks bacaan:',
                options: [
                    { id: 'a', text: 'つくえ', is_correct: false },
                    { id: 'b', text: 'ベッド', is_correct: false },
                    { id: 'c', text: 'テレビ', is_correct: true },
                    { id: 'd', text: 'パソコン', is_correct: false },
                ],
                explanation: 'Dalam teks dinyatakan secara jelas: 「テレビはありません」 (Tidak ada TV).',
            },
        ],
        choukai: [
            {
                id: 'n5-c1',
                audioScript: 'おんなの人：すみません、えきはどこですか。おとこの人：あそこですよ。ぎんこうのとなりです。おんなの人：ぎんこうのとなりですね。ありがとうございます。',
                maxPlays: 2,
                question: 'えきはどこにありますか。',
                subtext: 'Dengarkan audio percakapan lalu pilih jawaban yang tepat (maks. 2 kali putar):',
                options: [
                    { id: 'a', text: 'ぎんこうのとなり', is_correct: true },
                    { id: 'b', text: 'びょういんのまえ', is_correct: false },
                    { id: 'c', text: 'ゆうびんきょくのうしろ', is_correct: false },
                    { id: 'd', text: 'こうえんのなか', is_correct: false },
                ],
                explanation: 'Dalam audio, pria tersebut menjawab: 「ぎんこうのとなりです」 (Di sebelah bank).',
            },
            {
                id: 'n5-c2',
                audioScript: 'おとこの人：あした、何じにあいますか。おんなの人：えいがは２じからですから、１じ半にあいましょう。おとこの人：わかりました。１じ半ですね。',
                maxPlays: 2,
                question: 'ふたりはあした何じにあいますか。',
                subtext: 'Dengarkan audio percakapan lalu pilih jawaban yang tepat (maks. 2 kali putar):',
                options: [
                    { id: 'a', text: '１じ', is_correct: false },
                    { id: 'b', text: '１じはん', is_correct: true },
                    { id: 'c', text: '２じ', is_correct: false },
                    { id: 'd', text: '２じはん', is_correct: false },
                ],
                explanation: 'Film mulai pukul 2:00, sehingga mereka sepakat bertemu pukul 1:30 (１じ半).',
            },
            {
                id: 'n5-c3',
                audioScript: 'おんなの人：このりんごはひとついくらですか。みせの人：ひとつ１５０えんです。みっつで４００えんですよ。おんなの人：じゃあ、みっつください。',
                maxPlays: 2,
                question: 'おんなの人はいくら払いますか。',
                subtext: 'Dengarkan audio percakapan lalu pilih jawaban yang tepat (maks. 2 kali putar):',
                options: [
                    { id: 'a', text: '１５０えん', is_correct: false },
                    { id: 'b', text: '３００えん', is_correct: false },
                    { id: 'c', text: '４００えん', is_correct: true },
                    { id: 'd', text: '４５０えん', is_correct: false },
                ],
                explanation: 'Penjual menyebut 3 buah seharga 400 yen (みっつで４００えん), dan pembeli membeli 3 buah.',
            },
        ],
    },
};

/**
 * Menyiapkan soal ujian simulasi JLPT untuk level yang dipilih
 */
export async function getMockExamQuestions(level = 5, durationMode = 'mini') {
    const lvl = Number(level) || 5;
    const spec = JLPT_LEVEL_SPECS[lvl] || JLPT_LEVEL_SPECS[5];

    // Ambil bank soal dasar level
    const baseBank = MOCK_QUESTION_BANK[lvl] || MOCK_QUESTION_BANK[5];

    const questions = [];

    // 1. Moji & Goi Questions
    const goiPool = baseBank.moji_goi || [];
    goiPool.forEach((q, i) => {
        questions.push({
            ...q,
            sectionId: 'moji_goi',
            sectionTitle: '文字・語彙 (Moji & Goi)',
            indexNumber: questions.length + 1,
        });
    });

    // 2. Bunpo Questions
    const bunpoPool = baseBank.bunpo || [];
    bunpoPool.forEach((q, i) => {
        questions.push({
            ...q,
            sectionId: 'bunpo',
            sectionTitle: '文法 (Bunpo)',
            indexNumber: questions.length + 1,
        });
    });

    // 3. Dokkai Questions
    const dokkaiPool = baseBank.dokkai || [];
    dokkaiPool.forEach((q, i) => {
        questions.push({
            ...q,
            sectionId: 'dokkai',
            sectionTitle: '読解 (Dokkai)',
            indexNumber: questions.length + 1,
        });
    });

    // 4. Choukai Questions
    const choukaiPool = baseBank.choukai || [];
    choukaiPool.forEach((q) => {
        questions.push({
            ...q,
            sectionId: 'choukai',
            sectionTitle: '聴解 (Choukai)',
            indexNumber: questions.length + 1,
        });
    });

    return {
        spec,
        durationMinutes: durationMode === 'mini' ? spec.miniDurationMinutes : spec.durationMinutes,
        questions,
    };
}

/**
 * Menghitung penilaian akhir ujian simulasi JLPT resmi
 */
export function evaluateMockExamResults(userAnswers, questions, spec) {
    let correctCount = 0;
    const totalQuestions = questions.length;

    const sectionStats = {};
    spec.sections.forEach((s) => {
        sectionStats[s.id] = {
            title: s.title,
            maxWeight: s.weight,
            totalQuestions: 0,
            correctQuestions: 0,
            scaledScore: 0,
            isSectionPassed: true,
        };
    });

    questions.forEach((q) => {
        const sec = sectionStats[q.sectionId] || sectionStats['moji_goi'];
        sec.totalQuestions += 1;

        const ans = userAnswers[q.id];
        const isCorrect = ans && q.options.find((o) => o.id === ans)?.is_correct;

        if (isCorrect) {
            correctCount += 1;
            sec.correctQuestions += 1;
        }
    });

    // Skala nilai per seksi ke bobot resmi JLPT (misal 60 poin)
    let totalScore = 0;
    let anySectionFailed = false;

    Object.keys(sectionStats).forEach((key) => {
        const sec = sectionStats[key];
        if (sec.totalQuestions > 0) {
            sec.scaledScore = Math.round((sec.correctQuestions / sec.totalQuestions) * sec.maxWeight);
        } else {
            sec.scaledScore = sec.maxWeight;
        }

        if (sec.scaledScore < spec.sectionMinScore) {
            sec.isSectionPassed = false;
            anySectionFailed = true;
        }

        totalScore += sec.scaledScore;
    });

    const isTotalScorePassed = totalScore >= spec.passScore;
    const isOverallPassed = isTotalScorePassed && !anySectionFailed;

    return {
        isPassed: isOverallPassed,
        isTotalScorePassed,
        anySectionFailed,
        totalScore,
        maxScore: spec.maxScore,
        passThreshold: spec.passScore,
        sectionMinScore: spec.sectionMinScore,
        correctCount,
        totalQuestions,
        accuracy: Math.round((correctCount / (totalQuestions || 1)) * 100),
        sectionStats,
    };
}
