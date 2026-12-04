// GENERATED CODE - DO NOT MODIFY BY HAND
// coverage:ignore-file
// ignore_for_file: type=lint
// ignore_for_file: unused_element, deprecated_member_use, deprecated_member_use_from_same_package, use_function_type_syntax_for_parameters, unnecessary_const, avoid_init_to_null, invalid_override_different_default_values_named, prefer_expression_function_bodies, annotate_overrides, invalid_annotation_target, unnecessary_question_mark

part of 'rate_limit_info.dart';

// **************************************************************************
// FreezedGenerator
// **************************************************************************

// dart format off
T _$identity<T>(T value) => value;

/// @nodoc
mixin _$RateLimitInfo {

 String get key; int get currentCount; int get limit; int get ttlSeconds; int get remaining; bool get isWhitelisted;
/// Create a copy of RateLimitInfo
/// with the given fields replaced by the non-null parameter values.
@JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
$RateLimitInfoCopyWith<RateLimitInfo> get copyWith => _$RateLimitInfoCopyWithImpl<RateLimitInfo>(this as RateLimitInfo, _$identity);

  /// Serializes this RateLimitInfo to a JSON map.
  Map<String, dynamic> toJson();


@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is RateLimitInfo&&(identical(other.key, key) || other.key == key)&&(identical(other.currentCount, currentCount) || other.currentCount == currentCount)&&(identical(other.limit, limit) || other.limit == limit)&&(identical(other.ttlSeconds, ttlSeconds) || other.ttlSeconds == ttlSeconds)&&(identical(other.remaining, remaining) || other.remaining == remaining)&&(identical(other.isWhitelisted, isWhitelisted) || other.isWhitelisted == isWhitelisted));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,key,currentCount,limit,ttlSeconds,remaining,isWhitelisted);

@override
String toString() {
  return 'RateLimitInfo(key: $key, currentCount: $currentCount, limit: $limit, ttlSeconds: $ttlSeconds, remaining: $remaining, isWhitelisted: $isWhitelisted)';
}


}

/// @nodoc
abstract mixin class $RateLimitInfoCopyWith<$Res>  {
  factory $RateLimitInfoCopyWith(RateLimitInfo value, $Res Function(RateLimitInfo) _then) = _$RateLimitInfoCopyWithImpl;
@useResult
$Res call({
 String key, int currentCount, int limit, int ttlSeconds, int remaining, bool isWhitelisted
});




}
/// @nodoc
class _$RateLimitInfoCopyWithImpl<$Res>
    implements $RateLimitInfoCopyWith<$Res> {
  _$RateLimitInfoCopyWithImpl(this._self, this._then);

  final RateLimitInfo _self;
  final $Res Function(RateLimitInfo) _then;

/// Create a copy of RateLimitInfo
/// with the given fields replaced by the non-null parameter values.
@pragma('vm:prefer-inline') @override $Res call({Object? key = null,Object? currentCount = null,Object? limit = null,Object? ttlSeconds = null,Object? remaining = null,Object? isWhitelisted = null,}) {
  return _then(_self.copyWith(
key: null == key ? _self.key : key // ignore: cast_nullable_to_non_nullable
as String,currentCount: null == currentCount ? _self.currentCount : currentCount // ignore: cast_nullable_to_non_nullable
as int,limit: null == limit ? _self.limit : limit // ignore: cast_nullable_to_non_nullable
as int,ttlSeconds: null == ttlSeconds ? _self.ttlSeconds : ttlSeconds // ignore: cast_nullable_to_non_nullable
as int,remaining: null == remaining ? _self.remaining : remaining // ignore: cast_nullable_to_non_nullable
as int,isWhitelisted: null == isWhitelisted ? _self.isWhitelisted : isWhitelisted // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}

}


/// Adds pattern-matching-related methods to [RateLimitInfo].
extension RateLimitInfoPatterns on RateLimitInfo {
/// A variant of `map` that fallback to returning `orElse`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeMap<TResult extends Object?>(TResult Function( _RateLimitInfo value)?  $default,{required TResult orElse(),}){
final _that = this;
switch (_that) {
case _RateLimitInfo() when $default != null:
return $default(_that);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// Callbacks receives the raw object, upcasted.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case final Subclass2 value:
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult map<TResult extends Object?>(TResult Function( _RateLimitInfo value)  $default,){
final _that = this;
switch (_that) {
case _RateLimitInfo():
return $default(_that);}
}
/// A variant of `map` that fallback to returning `null`.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case final Subclass value:
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? mapOrNull<TResult extends Object?>(TResult? Function( _RateLimitInfo value)?  $default,){
final _that = this;
switch (_that) {
case _RateLimitInfo() when $default != null:
return $default(_that);case _:
  return null;

}
}
/// A variant of `when` that fallback to an `orElse` callback.
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return orElse();
/// }
/// ```

@optionalTypeArgs TResult maybeWhen<TResult extends Object?>(TResult Function( String key,  int currentCount,  int limit,  int ttlSeconds,  int remaining,  bool isWhitelisted)?  $default,{required TResult orElse(),}) {final _that = this;
switch (_that) {
case _RateLimitInfo() when $default != null:
return $default(_that.key,_that.currentCount,_that.limit,_that.ttlSeconds,_that.remaining,_that.isWhitelisted);case _:
  return orElse();

}
}
/// A `switch`-like method, using callbacks.
///
/// As opposed to `map`, this offers destructuring.
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case Subclass2(:final field2):
///     return ...;
/// }
/// ```

@optionalTypeArgs TResult when<TResult extends Object?>(TResult Function( String key,  int currentCount,  int limit,  int ttlSeconds,  int remaining,  bool isWhitelisted)  $default,) {final _that = this;
switch (_that) {
case _RateLimitInfo():
return $default(_that.key,_that.currentCount,_that.limit,_that.ttlSeconds,_that.remaining,_that.isWhitelisted);}
}
/// A variant of `when` that fallback to returning `null`
///
/// It is equivalent to doing:
/// ```dart
/// switch (sealedClass) {
///   case Subclass(:final field):
///     return ...;
///   case _:
///     return null;
/// }
/// ```

@optionalTypeArgs TResult? whenOrNull<TResult extends Object?>(TResult? Function( String key,  int currentCount,  int limit,  int ttlSeconds,  int remaining,  bool isWhitelisted)?  $default,) {final _that = this;
switch (_that) {
case _RateLimitInfo() when $default != null:
return $default(_that.key,_that.currentCount,_that.limit,_that.ttlSeconds,_that.remaining,_that.isWhitelisted);case _:
  return null;

}
}

}

/// @nodoc
@JsonSerializable()

class _RateLimitInfo extends RateLimitInfo {
  const _RateLimitInfo({required this.key, required this.currentCount, required this.limit, required this.ttlSeconds, required this.remaining, required this.isWhitelisted}): super._();
  factory _RateLimitInfo.fromJson(Map<String, dynamic> json) => _$RateLimitInfoFromJson(json);

@override final  String key;
@override final  int currentCount;
@override final  int limit;
@override final  int ttlSeconds;
@override final  int remaining;
@override final  bool isWhitelisted;

/// Create a copy of RateLimitInfo
/// with the given fields replaced by the non-null parameter values.
@override @JsonKey(includeFromJson: false, includeToJson: false)
@pragma('vm:prefer-inline')
_$RateLimitInfoCopyWith<_RateLimitInfo> get copyWith => __$RateLimitInfoCopyWithImpl<_RateLimitInfo>(this, _$identity);

@override
Map<String, dynamic> toJson() {
  return _$RateLimitInfoToJson(this, );
}

@override
bool operator ==(Object other) {
  return identical(this, other) || (other.runtimeType == runtimeType&&other is _RateLimitInfo&&(identical(other.key, key) || other.key == key)&&(identical(other.currentCount, currentCount) || other.currentCount == currentCount)&&(identical(other.limit, limit) || other.limit == limit)&&(identical(other.ttlSeconds, ttlSeconds) || other.ttlSeconds == ttlSeconds)&&(identical(other.remaining, remaining) || other.remaining == remaining)&&(identical(other.isWhitelisted, isWhitelisted) || other.isWhitelisted == isWhitelisted));
}

@JsonKey(includeFromJson: false, includeToJson: false)
@override
int get hashCode => Object.hash(runtimeType,key,currentCount,limit,ttlSeconds,remaining,isWhitelisted);

@override
String toString() {
  return 'RateLimitInfo(key: $key, currentCount: $currentCount, limit: $limit, ttlSeconds: $ttlSeconds, remaining: $remaining, isWhitelisted: $isWhitelisted)';
}


}

/// @nodoc
abstract mixin class _$RateLimitInfoCopyWith<$Res> implements $RateLimitInfoCopyWith<$Res> {
  factory _$RateLimitInfoCopyWith(_RateLimitInfo value, $Res Function(_RateLimitInfo) _then) = __$RateLimitInfoCopyWithImpl;
@override @useResult
$Res call({
 String key, int currentCount, int limit, int ttlSeconds, int remaining, bool isWhitelisted
});




}
/// @nodoc
class __$RateLimitInfoCopyWithImpl<$Res>
    implements _$RateLimitInfoCopyWith<$Res> {
  __$RateLimitInfoCopyWithImpl(this._self, this._then);

  final _RateLimitInfo _self;
  final $Res Function(_RateLimitInfo) _then;

/// Create a copy of RateLimitInfo
/// with the given fields replaced by the non-null parameter values.
@override @pragma('vm:prefer-inline') $Res call({Object? key = null,Object? currentCount = null,Object? limit = null,Object? ttlSeconds = null,Object? remaining = null,Object? isWhitelisted = null,}) {
  return _then(_RateLimitInfo(
key: null == key ? _self.key : key // ignore: cast_nullable_to_non_nullable
as String,currentCount: null == currentCount ? _self.currentCount : currentCount // ignore: cast_nullable_to_non_nullable
as int,limit: null == limit ? _self.limit : limit // ignore: cast_nullable_to_non_nullable
as int,ttlSeconds: null == ttlSeconds ? _self.ttlSeconds : ttlSeconds // ignore: cast_nullable_to_non_nullable
as int,remaining: null == remaining ? _self.remaining : remaining // ignore: cast_nullable_to_non_nullable
as int,isWhitelisted: null == isWhitelisted ? _self.isWhitelisted : isWhitelisted // ignore: cast_nullable_to_non_nullable
as bool,
  ));
}


}

// dart format on
