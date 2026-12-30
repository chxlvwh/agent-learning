import 'dotenv/config';

import {
    createConversation,
    addMessage,
    getConversation,
    getMessages,
} from './repositories/conversationRepository';

async function testRepository() {
    // 1. 创建会话
    const conversation = await createConversation('My first Agent conversation');

    console.log('创建会话成功：', conversation);

    // 2. 添加消息
    await addMessage(conversation.id, 'user', '你好，我正在学习 Agent 开发');

    await addMessage(conversation.id, 'assistant', '你好！我们开始学习吧。');

    // 3. 查询会话
    const result = await getConversation(conversation.id);

    console.log('查询会话：', result);

    // 4. 查询历史消息
    const messages = await getMessages(conversation.id);

    console.log('历史消息：', messages);
}

testRepository().catch(console.error);