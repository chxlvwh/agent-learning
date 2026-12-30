import 'dotenv/config';
import { supabase } from './lib/supabase';

async function testDatabaseConnection() {
    console.log('正在连接 Supabase...');

    const { data, error } = await supabase
        .from('conversations')
        .select('id')
        .limit(1);

    if (error) {
        console.error('数据库查询失败：', error.message);
        process.exitCode = 1;
        return;
    }

    console.log('Supabase 连接成功！');
    console.log('查询结果：', data);
}

testDatabaseConnection();