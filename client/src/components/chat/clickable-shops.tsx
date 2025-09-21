import React from 'react';
import { openVkContactByLink, findVkLinkForShopLine, VkContactOpenerCallbacks } from '@/lib/vk-contact-opener';

interface ClickableShopsProps {
  content: string;
  messageId: string;
  chatType: string;
  currentUserId?: string;
  callbacks: VkContactOpenerCallbacks;
}

interface ShopInfo {
  fullText: string;
  shopName: string;
  startIndex: number;
  endIndex: number;
  membersCount?: number;
  description?: string;
}

export function ClickableShops({ 
  content, 
  messageId, 
  chatType, 
  currentUserId,
  callbacks 
}: ClickableShopsProps) {

  // Улучшенный подход: ищем различные форматы магазинов
  const findShopsInText = (text: string): ShopInfo[] => {
    const shops: ShopInfo[] = [];
    const lines = text.split('\n');
    
    lines.forEach((line, lineIndex) => {
      // Более гибкий паттерн для bullet points (включая различные символы и Unicode)
      const bulletPattern = /^[\s]*(?:[•\-*●‣⁃▪▫◾◽▸▹►▻⭐🔥💎🏆🎯💪🌟✨🚀💫⚡]|\d+\.|\d+\))\s*/;
      
      if (!bulletPattern.test(line)) return;
      
      // Убираем bullet point и получаем основной текст
      const cleanLine = line.replace(bulletPattern, '').trim();
      if (!cleanLine) return;
      
      // Паттерн 1: Название с числом подписчиков в скобках
      // Примеры: "SHANTELLE / Женская одежда (3500)", "Магазин одежды (1500)"
      const numbersMatch = cleanLine.match(/^(.+?)\s*\((\d+(?:[\s,.]?\d+)*)\)(?:\s*(.*))?$/);
      
      if (numbersMatch) {
        let shopNameRaw = numbersMatch[1]?.trim();
        const membersRaw = numbersMatch[2]?.replace(/[\s,.]/g, '');
        const additionalInfo = numbersMatch[3]?.trim();
        const membersCount = membersRaw ? parseInt(membersRaw, 10) : undefined;
        
        if (shopNameRaw && shopNameRaw.length > 0 && isLikelyShopName(shopNameRaw)) {
          const { shopName, description } = parseShopNameAndDescription(shopNameRaw, additionalInfo);
          
          const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount,
            description
          });
          return;
        }
      }
      
      // Паттерн 2: Название с описанием или VK ссылкой через различные разделители
      // Примеры: "SHANTELLE - Женская одежда", "Магазин / модная одежда", "Store 🔥 Молодежная мода"
      // "Brand — https://vk.com/brand", "Shop – https://vk.com/shop"
      const descriptionMatch = cleanLine.match(/^(.+?)(?:\s*[-/|—–]\s*|(?:\s+[🔥⭐💎🏆🎯💪🌟✨🚀💫⚡]\s*))(.+)$/);
      
      if (descriptionMatch) {
        const shopNameRaw = descriptionMatch[1]?.trim();
        const descriptionRaw = descriptionMatch[2]?.trim();
        
        if (shopNameRaw && shopNameRaw.length > 0 && isLikelyShopName(shopNameRaw)) {
          const { shopName } = parseShopNameAndDescription(shopNameRaw);
          
          const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount: undefined,
            description: descriptionRaw
          });
          return;
        }
      }
      
      // Паттерн 3: Простое название магазина без дополнительной информации
      // Примеры: "SHANTELLE", "Магазин модной одежды"
      if (cleanLine.length > 2 && !cleanLine.includes('http') && isLikelyShopName(cleanLine)) {
        const { shopName, description } = parseShopNameAndDescription(cleanLine);
        
        if (shopName && shopName.length > 0) {
          const { startIndex, endIndex } = calculateLinePosition(lines, lineIndex, line);
          
          shops.push({
            fullText: line.trim(),
            shopName,
            startIndex,
            endIndex,
            membersCount: undefined,
            description
          });
        }
      }
    });
    
    return shops;
  };

  // Парсит название магазина и описание, убирая лишние символы
  const parseShopNameAndDescription = (rawName: string, additionalInfo?: string) => {
    // Убираем markdown форматирование, кавычки и лишние символы
    let shopName = rawName
      .replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1') // Убираем **text** -> text
      .replace(/[`'"«»""'']/g, '') // Убираем кавычки
      .trim();
    
    // Извлекаем основное название (до первого слэша, если есть)
    const mainNameMatch = shopName.match(/^([^/]+)/);
    if (mainNameMatch) {
      const mainName = mainNameMatch[1].trim();
      const afterSlash = shopName.substring(mainName.length + 1).trim();
      
      return {
        shopName: mainName,
        description: afterSlash || additionalInfo
      };
    }
    
    return {
      shopName,
      description: additionalInfo
    };
  };

  // Вычисляет точную позицию строки в тексте
  const calculateLinePosition = (lines: string[], lineIndex: number, line: string) => {
    let startIndex = 0;
    for (let i = 0; i < lineIndex; i++) {
      startIndex += lines[i].length + 1; // +1 для символа переноса строки
    }
    const endIndex = startIndex + line.length;
    
    return { startIndex, endIndex };
  };

  // Проверяет, похоже ли это на название магазина (а не на описание или категорию)
  const isLikelyShopName = (text: string): boolean => {
    // Убираем markdown форматирование для анализа, но не исключаем такие тексты
    const cleanText = text.replace(/\*{1,3}([^*]+)\*{1,3}/g, '$1').trim();
    
    // Строго ограничиваем длину - максимум 50 символов для названия магазина (увеличено для markdown)
    if (cleanText.length > 50) return false;
    
    // Исключаем тексты со служебными словами (типичные для описаний)
    const excludeWords = [
      'по заявкам', 'поставщиков', 'ассортиментом', 'сегмент', 'категория',
      'раздел', 'направление', 'специализация', 'для клиентов', 'предназначен',
      'включает', 'представляет', 'охватывает', 'содержит', 'состоит',
      'мульбрэнды', 'призводящие', 'конкретных оптовых', 'рекомендован',
      'предлагаем', 'выделил', 'топовые', 'компании', 'бренды', 'фирмы',
      'производящие', 'занимающиеся', 'специализирующиеся', 'деятельность',
      'услуги', 'товары', 'продукция', 'ассортимент', 'список', 'группа',
      'автоматическая', 'фильтрация', 'клиентов', 'совместимости', 'подходящие',
      'неподходящие', 'функций', 'возможность', 'анализ', 'управление', 
      'создание', 'улучшенное', 'расширенный', 'команды', 'номерами'
    ];
    
    const lowerCleanText = cleanText.toLowerCase();
    if (excludeWords.some(word => lowerCleanText.includes(word))) return false;
    
    // Исключаем строки с большим количеством служебных слов
    const serviceWords = ['в', 'на', 'с', 'из', 'для', 'по', 'при', 'через', 'под', 'над', 'или', 'и', 'а', 'но'];
    const wordCount = cleanText.split(/\s+/).length;
    const serviceWordCount = serviceWords.filter(word => 
      lowerCleanText.includes(` ${word} `) || 
      lowerCleanText.startsWith(`${word} `) || 
      lowerCleanText.endsWith(` ${word}`)
    ).length;
    
    // Если больше 25% служебных слов - скорее всего это описание
    if (wordCount > 2 && serviceWordCount / wordCount > 0.25) return false;
    
    // Исключаем тексты с двоеточием (типичные для описаний/категорий)
    if (cleanText.includes(':') && !cleanText.match(/^[A-Za-zА-Яа-я0-9\s]+:\s*[A-Za-zА-Яа-я0-9\s,]+$/)) return false;
    
    // Исключаем тексты со скобками, если они слишком описательные
    if (cleanText.includes('(') && cleanText.includes(')') && wordCount > 4) return false;
    
    return true;
  };

  const handleShopClick = async (shopInfo: ShopInfo) => {
    console.log('🏪 Click on shop!', { shopInfo, currentUserId });
    
    if (!currentUserId) {
      callbacks.onShowToast(
        "Ошибка",
        "Необходимо войти в систему",
        "destructive"
      );
      return;
    }

    // Находим VK ссылку, связанную с этим конкретным магазином
    const vkLink = findVkLinkForShopLine(content, shopInfo.startIndex, shopInfo.endIndex);
    
    if (!vkLink) {
      callbacks.onShowToast(
        "❌ VK ссылка не найдена",
        `Для магазина "${shopInfo.shopName}" не найдена соответствующая VK ссылка`,
        "destructive"
      );
      return;
    }
    
    console.log('🔗 Using VK link for shop:', { shopName: shopInfo.shopName, vkLink });

    // Подготавливаем сообщение для магазина
    const initialMessage = `Здравствуйте! Интересует сотрудничество с магазином "${shopInfo.shopName}". 
${shopInfo.membersCount ? `Заметили, что у вас ${shopInfo.membersCount.toLocaleString()} подписчиков` : ''}. 
Хотели бы обсудить возможности совместной работы.`;

    // Открываем контакт через shared helper
    await openVkContactByLink(
      vkLink,
      callbacks,
      initialMessage,
      shopInfo.shopName,
      currentUserId
    );
  };

  const parseShops = (text: string): ShopInfo[] => {
    return findShopsInText(text);
  };

  const renderContentWithClickableShops = () => {
    const shops = parseShops(content);
    
    if (shops.length === 0) {
      // Нет магазинов - рендерим обычный текст с переносами строк
      return (
        <div className="text-xs">
          {content.split('\n').map((line, index) => (
            <div key={index}>{line || '\u00A0'}</div>
          ))}
        </div>
      );
    }

    const elements: JSX.Element[] = [];
    let lastIndex = 0;

    shops.forEach((shop, index) => {
      // Добавляем текст до магазина с правильными переносами строк
      if (shop.startIndex > lastIndex) {
        const textBefore = content.slice(lastIndex, shop.startIndex);
        if (textBefore.trim()) {
          elements.push(
            <div key={`text-${index}`} className="text-xs">
              {textBefore.split('\n').map((line, lineIndex) => (
                <div key={lineIndex}>{line || '\u00A0'}</div>
              ))}
            </div>
          );
        }
      }

      // Получаем VK ссылку для отображения
      const vkLink = findVkLinkForShopLine(content, shop.startIndex, shop.endIndex);
      const displayLink = vkLink ? vkLink.replace('https://', '').replace('http://', '') : 'vk.com';

      // Добавляем компактный кликабельный магазин
      elements.push(
        <div
          key={`shop-${index}`}
          className="clickable-shop cursor-pointer bg-orange-500/20 hover:bg-orange-500/40 border border-orange-400/50 hover:border-orange-400 rounded-md px-1 py-0.5 my-0.5 transition-all duration-200 transform hover:-translate-y-0.5 hover:shadow-lg inline-block w-full"
          onClick={() => handleShopClick(shop)}
          title={`Нажмите, чтобы написать магазину "${shop.shopName}"`}
          data-testid={`clickable-shop-${index}`}
          style={{ 
            boxShadow: '0 0 6px rgba(249, 115, 22, 0.15)',
            border: '1px solid rgba(249, 115, 22, 0.4)'
          }}
        >
          <div className="flex justify-between items-center">
            {/* Название магазина слева */}
            <span className="font-bold text-orange-200 text-xs leading-tight truncate flex-1 pr-2">
              {shop.shopName}
            </span>
            
            {/* VK ссылка справа */}
            <span className="text-orange-400/70 text-[10px] leading-tight flex-shrink-0">
              {displayLink}
            </span>
          </div>
        </div>
      );

      lastIndex = shop.endIndex;
    });

    // Добавляем оставшийся текст после последнего магазина с переносами строк
    if (lastIndex < content.length) {
      const textAfter = content.slice(lastIndex);
      if (textAfter.trim()) {
        elements.push(
          <div key="text-end" className="text-xs">
            {textAfter.split('\n').map((line, lineIndex) => (
              <div key={lineIndex}>{line || '\u00A0'}</div>
            ))}
          </div>
        );
      }
    }

    return <div className="space-y-1">{elements}</div>;
  };

  return renderContentWithClickableShops();
}