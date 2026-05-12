# 手机摄像头连接功能集成说明

## 已创建的文件

### 1. 核心服务
- `src/services/video/PhoneCameraConnector.ts` - WebRTC 连接管理
- `src/hooks/usePhoneCamera.ts` - React Hook 封装

### 2. UI 组件
- `src/components/canvas/PhoneCameraQR.tsx` - 二维码连接对话框
- `src/components/canvas/CameraBubble.tsx` - 已更新，支持手机摄像头指示器
- `src/pages/PhoneCameraPage.tsx` - 手机端连接页面

### 3. API 路由
- `api/signaling/[code].ts` - 信令服务器（offer/answer 交换）
- `api/signaling/[code]/answer.ts` - answer 端点

## 需要手动集成到 App.tsx 的代码

### 1. 导入 hook
```typescript
import { usePhoneCamera } from "@/hooks"
import { PhoneCameraQR } from "@/components/canvas"
```

### 2. 在 App 组件中使用
```typescript
const {
  isConnected: isPhoneConnected,
  isConnecting: isPhoneConnecting,
  stream: phoneStream,
  connectionCode,
  startPhoneConnection,
  disconnectPhone
} = usePhoneCamera()

const [showPhoneQR, setShowPhoneQR] = useState(false)
```

### 3. 处理手机摄像头连接
```typescript
const handleConnectPhone = useCallback(async () => {
  setShowPhoneQR(true)
  await startPhoneConnection()
}, [startPhoneConnection])

const handlePhoneConnectSuccess = useCallback((stream: MediaStream) => {
  // 使用手机摄像头流替换电脑摄像头
  // 这里需要将 stream 传递给 CameraBubble
}, [])
```

### 4. 更新 CameraBubble 调用
```typescript
<CameraBubble
  stream={isPhoneConnected ? phoneStream : (isCameraEnabled ? cameraStream : null)}
  onConnectPhone={() => setShowPhoneQR(true)}
  isPhoneConnected={isPhoneConnected}
  // ... 其他 props
/>
```

### 5. 添加 PhoneCameraQR 组件
```typescript
{showPhoneQR && (
  <PhoneCameraQR
    onConnect={(stream) => {
      handlePhoneConnectSuccess(stream)
      setShowPhoneQR(false)
    }}
    onClose={() => setShowPhoneQR(false)}
    onError={(error) => console.error(error)}
  />
)}
```

### 6. 添加手机摄像头页面路由
在 App.tsx 的路由部分添加：
```typescript
if (window.location.pathname === "/phone-camera") {
  return <PhoneCameraPage />
}
```

## 使用流程

1. 用户在电脑上点击"连接手机摄像头"
2. 显示二维码和连接码
3. 用户用手机扫描二维码
4. 手机打开 `/phone-camera` 页面
5. 手机授权摄像头权限
6. WebRTC 建立连接
7. 手机视频流显示在电脑的摄像头气泡中

## 注意事项

1. **同一 WiFi**：手机和电脑必须在同一局域网
2. **HTTPS**：生产环境需要 HTTPS 才能使用摄像头
3. **信令服务器**：当前使用简单的内存存储，生产环境建议使用 Redis
4. **二维码生成**：当前使用占位符，建议安装 `qrcode.react` 库

## 安装依赖

```bash
npm install qrcode.react
```

## 启动开发服务器

```bash
npm run dev
```

手机访问：`http://<电脑IP>:3000/phone-camera`
