package com.medicycle.controller;

import com.medicycle.service.FileStorageService;
import com.medicycle.security.UserPrincipal;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.util.Map;

@RestController
@RequestMapping("/api/files")
@RequiredArgsConstructor
public class FileController {

    private final FileStorageService fileStorageService;

    private String uploadFolder(String folder, UserPrincipal principal) {
        if (folder.equals("verification-docs")) return folder + "-" + principal.getId();
        if (folder.startsWith("verification-docs-")) throw new IllegalArgumentException("Invalid upload folder");
        return folder;
    }

    @PostMapping("/upload")
    public ResponseEntity<Map<String, String>> uploadFile(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "folder", defaultValue = "general") String folder) {
        String url = fileStorageService.storeFile(file, uploadFolder(folder, principal));
        return ResponseEntity.ok(Map.of("url", url, "filename", file.getOriginalFilename()));
    }

    @PostMapping("/upload/multiple")
    public ResponseEntity<Map<String, Object>> uploadMultipleFiles(
            @AuthenticationPrincipal UserPrincipal principal,
            @RequestParam("files") MultipartFile[] files,
            @RequestParam(value = "folder", defaultValue = "general") String folder) {
        java.util.List<String> urls = new java.util.ArrayList<>();
        for (MultipartFile file : files) {
            urls.add(fileStorageService.storeFile(file, uploadFolder(folder, principal)));
        }
        return ResponseEntity.ok(Map.of("urls", urls, "count", urls.size()));
    }
}
